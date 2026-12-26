-- DEENPARTNER FINAL SQL. Paste everything into Supabase > SQL Editor and press Run.
-- It first ERASES any earlier DeenPartner tables and functions, so it works whatever you ran before.
-- Use it only NOW, before real users join. Never run it after launch.
drop table if exists public.reports, public.public_players, public.milestones, public.activity, public.members, public.groups, public.profiles cascade;
do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('need_member','set_name','create_group','join_group','leave_group','my_groups','pending_members','decide_member','set_group_options','set_group_categories',
     'group_versus','sync_activity','group_board','add_milestone','group_milestones','delete_account','set_public','leave_public','my_public','public_board','report_player')
  loop execute 'drop function ' || f.sig || ' cascade'; end loop;
end $$;

-- DeenPartner groups. Paste all of this into Supabase > SQL Editor and press Run (once).
-- Tables are closed to direct access. The app can only use the functions below.
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, name text not null check (char_length(name) between 1 and 24));
create table public.groups (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 2 and 40),
  type text not null check (type in ('family','friends','community')), code text not null unique,
  approval boolean not null default false, versus boolean not null default false, created_at timestamptz not null default now());
create table public.members (group_id uuid references public.groups(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')), status text not null default 'active' check (status in ('active','pending')), joined_at timestamptz not null default clock_timestamp(), primary key (group_id, user_id));
-- One row per person, day and category: syncing again replaces the number, so nothing is counted twice.
create table public.activity (user_id uuid references public.profiles(id) on delete cascade, day date not null,
  category text not null check (category in ('istighfar','durood','zikr')), count int not null check (count between 0 and 100000), primary key (user_id, day, category));
create table public.milestones (id uuid primary key default gen_random_uuid(), group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 60), category text not null check (category in ('istighfar','durood','zikr')),
  target int not null check (target between 100 and 100000000), starts date not null, created_at timestamptz not null default now());

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.activity enable row level security;
alter table public.milestones enable row level security;

create function public.need_member(p_group uuid) returns text language plpgsql security definer set search_path = public as $$
declare r text; begin
  select role into r from members where group_id = p_group and user_id = auth.uid() and status = 'active';
  if r is null then raise exception 'You are not a member of this group'; end if;
  return r;
end $$;

create function public.set_name(p_name text) returns void language sql security definer set search_path = public as $$
  insert into profiles (id, name) values (auth.uid(), trim(p_name)) on conflict (id) do update set name = excluded.name
$$;

create function public.create_group(p_name text, p_type text) returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid; begin
  if (select count(*) from members where user_id = auth.uid()) >= 20 then raise exception 'You can be in up to 20 groups'; end if;
  insert into groups (name, type, code) values (trim(p_name), p_type, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))) returning id into g;
  insert into members (group_id, user_id, role) values (g, auth.uid(), 'admin');
  return g;
end $$;

create function public.join_group(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare g groups; begin
  select * into g from groups where code = upper(trim(p_code)) for update;
  if g.id is null then raise exception 'No group has that code'; end if;
  if exists (select 1 from members where group_id = g.id and user_id = auth.uid()) then return g.id; end if;
  if (select count(*) from members where user_id = auth.uid()) >= 20 then raise exception 'You can be in up to 20 groups'; end if;
  if (select count(*) from members where group_id = g.id) >= (case when g.type = 'community' then 1000 else 100 end) then raise exception 'This group is full'; end if;
  insert into members (group_id, user_id, status) values (g.id, auth.uid(), case when g.approval then 'pending' else 'active' end);
  return g.id;
end $$;

create function public.leave_group(p_group uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from members where group_id = p_group and user_id = auth.uid();
  if not found then raise exception 'You are not a member of this group'; end if;
  if not exists (select 1 from members where group_id = p_group and status = 'active') then delete from groups where id = p_group;
  elsif not exists (select 1 from members where group_id = p_group and role = 'admin') then
    update members set role = 'admin' where group_id = p_group and user_id =
      (select user_id from members where group_id = p_group and status = 'active' order by joined_at limit 1);
  end if;
end $$;

create function public.my_groups() returns table (id uuid, name text, type text, code text, role text, status text, approval boolean, versus boolean, members bigint)
language sql security definer set search_path = public as $$
  select g.id, g.name, g.type, case when m.status = 'active' then g.code end, m.role, m.status, g.approval, g.versus,
    (select count(*) from members x where x.group_id = g.id and x.status = 'active')
  from members m join groups g on g.id = m.group_id where m.user_id = auth.uid() order by g.created_at
$$;

create function public.pending_members(p_group uuid) returns table (user_id uuid, name text) language plpgsql security definer set search_path = public as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  return query select m.user_id, p.name from members m join profiles p on p.id = m.user_id where m.group_id = p_group and m.status = 'pending' order by m.joined_at;
end $$;

-- Accept a request, or remove a member or request.
create function public.decide_member(p_group uuid, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  if p_user = auth.uid() then raise exception 'Use Leave group for yourself'; end if;
  if p_accept then update members set status = 'active' where group_id = p_group and user_id = p_user;
  else delete from members where group_id = p_group and user_id = p_user and role <> 'admin'; end if;
end $$;

create function public.set_group_options(p_group uuid, p_approval boolean, p_versus boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  update groups set approval = p_approval, versus = p_versus where id = p_group;
end $$;

-- Only groups whose admin turned on contests are listed to other groups.
create function public.group_versus(p_category text, p_from date) returns table (name text, total bigint, members bigint, is_mine boolean)
language sql security definer set search_path = public as $$
  select g.name, coalesce(sum(a.count), 0)::bigint, count(distinct m.user_id),
    exists (select 1 from members x where x.group_id = g.id and x.user_id = auth.uid() and x.status = 'active')
  from groups g join members m on m.group_id = g.id and m.status = 'active'
  left join activity a on a.user_id = m.user_id and a.category = p_category and a.day >= p_from
  where g.versus group by g.id order by 2 desc, 1 limit 50
$$;

create function public.sync_activity(p_rows jsonb) returns void language sql security definer set search_path = public as $$
  insert into activity (user_id, day, category, count)
  select auth.uid(), r.day, r.category, least(greatest(r.count, 0), 100000)
  from jsonb_to_recordset(p_rows) as r(day date, category text, count int)
  where r.day <= current_date + 1
  on conflict (user_id, day, category) do update set count = excluded.count
$$;

create function public.group_board(p_group uuid, p_category text, p_from date) returns table (user_id uuid, name text, total bigint, is_me boolean, role text)
language plpgsql security definer set search_path = public as $$
begin
  perform need_member(p_group);
  return query select m.user_id, p.name, coalesce(sum(a.count), 0)::bigint, m.user_id = auth.uid(), m.role
  from members m join profiles p on p.id = m.user_id
  left join activity a on a.user_id = m.user_id and a.category = p_category and a.day >= p_from
  where m.group_id = p_group and m.status = 'active' group by m.user_id, p.name, m.role order by 3 desc, 2;
end $$;

create function public.add_milestone(p_group uuid, p_title text, p_category text, p_target int, p_starts date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Only group admins can create milestones'; end if;
  insert into milestones (group_id, title, category, target, starts) values (p_group, trim(p_title), p_category, p_target, p_starts);
end $$;

create function public.group_milestones(p_group uuid) returns table (title text, category text, target int, done bigint, mine bigint)
language plpgsql security definer set search_path = public as $$
begin
  perform need_member(p_group);
  return query select ms.title, ms.category, ms.target, coalesce(sum(a.count), 0)::bigint,
    coalesce(sum(a.count) filter (where a.user_id = auth.uid()), 0)::bigint
  from milestones ms
  left join members m on m.group_id = ms.group_id and m.status = 'active'
  left join activity a on a.user_id = m.user_id and a.category = ms.category and a.day >= ms.starts
  where ms.group_id = p_group group by ms.id order by ms.created_at desc;
end $$;

create function public.delete_account() returns void language plpgsql security definer set search_path = public as $$
declare g uuid; begin
  for g in select group_id from members where user_id = auth.uid() loop perform leave_group(g); end loop;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.set_name, public.create_group, public.join_group, public.leave_group, public.my_groups,
  public.pending_members, public.decide_member, public.set_group_options, public.group_versus, public.sync_activity, public.group_board, public.add_milestone, public.group_milestones, public.delete_account to authenticated;

-- Extra hardening: temporary objects are searched last inside these functions.
alter function public.need_member set search_path = public, pg_temp;
alter function public.set_name set search_path = public, pg_temp;
alter function public.create_group set search_path = public, pg_temp;
alter function public.join_group set search_path = public, pg_temp;
alter function public.leave_group set search_path = public, pg_temp;
alter function public.my_groups set search_path = public, pg_temp;
alter function public.pending_members set search_path = public, pg_temp;
alter function public.decide_member set search_path = public, pg_temp;
alter function public.set_group_options set search_path = public, pg_temp;
alter function public.group_versus set search_path = public, pg_temp;
alter function public.sync_activity set search_path = public, pg_temp;
alter function public.group_board set search_path = public, pg_temp;
alter function public.add_milestone set search_path = public, pg_temp;
alter function public.group_milestones set search_path = public, pg_temp;
alter function public.delete_account set search_path = public, pg_temp;

-- DeenPartner district, country and world boards. Run ONCE, after setup.sql.
-- Joining is optional. Only people who join are listed.
create table public.public_players (user_id uuid primary key references public.profiles(id) on delete cascade,
  country text not null check (country ~ '^[A-Z]{2}$'), district text not null check (char_length(district) between 2 and 40), joined date not null default current_date);
create table public.reports (reporter uuid references public.profiles(id) on delete cascade, target uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (reporter, target));
alter table public.public_players enable row level security;
alter table public.reports enable row level security;

create function public.set_public(p_country text, p_district text) returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public_players (user_id, country, district) values (auth.uid(), upper(p_country), initcap(trim(p_district)))
  on conflict (user_id) do update set country = excluded.country, district = excluded.district
$$;

create function public.leave_public() returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public_players where user_id = auth.uid()
$$;

create function public.my_public() returns table (country text, district text) language sql security definer set search_path = public, pg_temp as $$
  select p.country, p.district from public_players p where p.user_id = auth.uid()
$$;

-- Top 50 plus your own row. Each day counts at most 5000, from the day you joined.
-- A person reported by 5 different people is hidden from others.
create function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, f.name, p.district, coalesce(sum(least(a.count, 5000)), 0)::bigint as total
    from public_players p join profiles f on f.id = p.user_id
    left join activity a on a.user_id = p.user_id and a.category = p_category and a.day >= greatest(p_from, p.joined)
    where (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))
      and (p.user_id = auth.uid() or (select count(*) from reports r where r.target = p.user_id) < 5)
    group by p.user_id, f.name, p.district),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s)
  select r.user_id, r.name, r.district, r.total, r.user_id = auth.uid(), r.place from ranked r
  where r.place <= 50 or r.user_id = auth.uid() order by r.place, r.name limit 60
$$;

create function public.report_player(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public_players where user_id = auth.uid()) then raise exception 'Join the public board first'; end if;
  if p_user <> auth.uid() then insert into reports (reporter, target) values (auth.uid(), p_user) on conflict do nothing; end if;
end $$;

revoke execute on function public.set_public, public.leave_public, public.my_public, public.public_board, public.report_player from public, anon;
grant execute on function public.set_public, public.leave_public, public.my_public, public.public_board, public.report_player to authenticated;

-- Adds Quran (pages read) and lets group admins choose categories. Run ONCE, after setup.sql and public-boards.sql.
alter table public.activity drop constraint activity_category_check;
alter table public.activity add constraint activity_category_check check (category in ('istighfar','durood','zikr','quran'));
alter table public.milestones drop constraint milestones_category_check;
alter table public.milestones add constraint milestones_category_check check (category in ('istighfar','durood','zikr','quran'));
alter table public.milestones drop constraint milestones_target_check;
alter table public.milestones add constraint milestones_target_check check (target between 10 and 100000000);
alter table public.groups add column categories text[] not null default array['istighfar','durood','zikr','quran']
  check (cardinality(categories) >= 1 and categories <@ array['istighfar','durood','zikr','quran']);

drop function public.my_groups();
create function public.my_groups() returns table (id uuid, name text, type text, code text, role text, status text, approval boolean, versus boolean, members bigint, categories text[])
language sql security definer set search_path = public, pg_temp as $$
  select g.id, g.name, g.type, case when m.status = 'active' then g.code end, m.role, m.status, g.approval, g.versus,
    (select count(*) from members x where x.group_id = g.id and x.status = 'active'), g.categories
  from members m join groups g on g.id = m.group_id where m.user_id = auth.uid() order by g.created_at
$$;

create function public.set_group_categories(p_group uuid, p_categories text[]) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  update groups set categories = p_categories where id = p_group;
end $$;

create or replace function public.group_versus(p_category text, p_from date) returns table (name text, total bigint, members bigint, is_mine boolean)
language sql security definer set search_path = public, pg_temp as $$
  select g.name, coalesce(sum(a.count), 0)::bigint, count(distinct m.user_id),
    exists (select 1 from members x where x.group_id = g.id and x.user_id = auth.uid() and x.status = 'active')
  from groups g join members m on m.group_id = g.id and m.status = 'active'
  left join activity a on a.user_id = m.user_id and a.category = p_category and a.day >= p_from
  where g.versus and p_category = any(g.categories) group by g.id order by 2 desc, 1 limit 50
$$;

-- Public boards: at most 60 Quran pages or 5000 counts a day.
create or replace function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, f.name, p.district, coalesce(sum(least(a.count, case p_category when 'quran' then 60 when 'ayahs' then 1000 else 5000 end)), 0)::bigint as total
    from public_players p join profiles f on f.id = p.user_id
    left join activity a on a.user_id = p.user_id and a.category = p_category and a.day >= greatest(p_from, p.joined)
    where (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))
      and (p.user_id = auth.uid() or (select count(*) from reports r where r.target = p.user_id) < 5)
    group by p.user_id, f.name, p.district),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s)
  select r.user_id, r.name, r.district, r.total, r.user_id = auth.uid(), r.place from ranked r
  where r.place <= 50 or r.user_id = auth.uid() order by r.place, r.name limit 60
$$;

revoke execute on function public.my_groups, public.set_group_categories from public, anon;
grant execute on function public.my_groups, public.set_group_categories to authenticated;

-- Flexible categories: a new daily count added to the app later needs no more SQL.
alter table public.activity drop constraint activity_category_check;
alter table public.activity add constraint activity_category_check check (category ~ '^[a-z_]{2,24}$');
alter table public.milestones drop constraint milestones_category_check;
alter table public.milestones add constraint milestones_category_check check (category ~ '^[a-z_]{2,24}$');
alter table public.groups drop constraint groups_categories_check;
alter table public.groups add constraint groups_categories_check check (cardinality(categories) between 1 and 20);
alter table public.groups alter column categories set default array['istighfar','durood','zikr','quran','ayahs'];
