-- DEENPARTNER SQL. SAFE: it erases no data. Paste all of it into Supabase > SQL Editor and press Run.
-- It works whatever was run before (or nothing), and running it again does no harm.
-- Supabase may warn about "destructive operations": only old functions are replaced.

-- Old app functions are removed here and created again below. Tables and rows are not touched.
do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('need_member','set_name','create_group','join_group','leave_group','my_groups','pending_members','decide_member','set_group_options','set_group_categories',
     'group_versus','sync_activity','group_board','add_milestone','group_milestones','delete_account','set_public','leave_public','my_public','public_board','report_player')
  loop execute 'drop function ' || f.sig || ' cascade'; end loop;
end $$;

-- Tables are closed to direct access. The app can only use the functions below.
create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade, name text not null check (char_length(name) between 1 and 24));
create table if not exists public.groups (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 2 and 40),
  type text not null check (type in ('family','friends','community')), code text not null unique,
  approval boolean not null default false, versus boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.members (group_id uuid references public.groups(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')), status text not null default 'active' check (status in ('active','pending')), joined_at timestamptz not null default clock_timestamp(), primary key (group_id, user_id));
-- One row per person, day and category: syncing again replaces the number, so nothing is counted twice.
create table if not exists public.activity (user_id uuid references public.profiles(id) on delete cascade, day date not null,
  category text not null check (category in ('istighfar','durood','zikr')), count int not null check (count between 0 and 100000), primary key (user_id, day, category));
create table if not exists public.milestones (id uuid primary key default gen_random_uuid(), group_id uuid not null references public.groups(id) on delete cascade,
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
  if (select count(*) from members where user_id = auth.uid()) >= 1 then raise exception 'You can be in only one group. Leave it first.'; end if;
  insert into groups (name, type, code) values (trim(p_name), p_type, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))) returning id into g;
  insert into members (group_id, user_id, role) values (g, auth.uid(), 'admin');
  return g;
end $$;

create function public.join_group(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare g groups; begin
  select * into g from groups where code = upper(trim(p_code)) for update;
  if g.id is null then raise exception 'No group has that code'; end if;
  if exists (select 1 from members where group_id = g.id and user_id = auth.uid()) then return g.id; end if;
  if (select count(*) from members where user_id = auth.uid()) >= 1 then raise exception 'You can be in only one group. Leave it first.'; end if;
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

create table if not exists public.public_players (user_id uuid primary key references public.profiles(id) on delete cascade,
  country text not null check (country ~ '^[A-Z]{2}$'), district text not null check (char_length(district) between 2 and 40), joined date not null default current_date);
create table if not exists public.reports (reporter uuid references public.profiles(id) on delete cascade, target uuid references public.profiles(id) on delete cascade,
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

-- Top 50 plus your own row. Counts from the day you joined.
-- A person reported by 5 different people is hidden from others.
create function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, f.name, p.district, coalesce(sum(a.count), 0)::bigint as total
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

alter table public.activity drop constraint if exists activity_category_check;
alter table public.milestones drop constraint if exists milestones_category_check;
alter table public.milestones drop constraint if exists milestones_target_check;
alter table public.milestones add constraint milestones_target_check check (target between 10 and 100000000);
alter table public.groups drop constraint if exists groups_categories_check;
alter table public.groups add column if not exists categories text[] not null default array['istighfar','durood','zikr','quran']
  ;

drop function if exists public.my_groups();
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

-- Public boards.
create or replace function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, f.name, p.district, coalesce(sum(a.count), 0)::bigint as total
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
alter table public.activity drop constraint if exists activity_category_check;
alter table public.activity add constraint activity_category_check check (category ~ '^[a-z_]{2,24}$');
alter table public.milestones drop constraint if exists milestones_category_check;
alter table public.milestones add constraint milestones_category_check check (category ~ '^[a-z_]{2,24}$');
alter table public.groups drop constraint if exists groups_categories_check;
alter table public.groups add constraint groups_categories_check check (cardinality(categories) between 1 and 20);
alter table public.groups alter column categories set default array['istighfar','durood','zikr','quran','ayahs'];

-- Everything added since.
alter table public.profiles add column if not exists hidden text[] not null default '{}' check (cardinality(hidden) <= 20);

create or replace function public.set_hidden(p_categories text[]) returns void language sql security definer set search_path = public, pg_temp as $$
  update profiles set hidden = coalesce(p_categories, '{}') where id = auth.uid()
$$;

-- Group codes can now be seen, so family and friends groups made earlier start asking the admin first.
-- This happens only the first time this script runs; admins can change it back in Settings.
do $$ begin
  if to_regclass('public.group_history') is null then update public.groups set approval = true where type <> 'community'; end if;
end $$;

-- A group's own record: what each member counted while in the group. It stays when someone leaves,
-- and goes when that person deletes their account or the group is deleted. Monthly rankings never erase it.
create table if not exists public.group_history (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null, category text not null, count int not null,
  primary key (group_id, user_id, day, category));
alter table public.group_history enable row level security;

create or replace function public.keep_group_history() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into group_history (group_id, user_id, day, category, count)
  select m.group_id, new.user_id, new.day, new.category, new.count from members m
  where m.user_id = new.user_id and m.status = 'active' and new.day >= m.joined_at::date
  on conflict (group_id, user_id, day, category) do update set count = excluded.count where group_history.count <> excluded.count;
  return new;
end $$;
drop trigger if exists keep_group_history on public.activity;
create trigger keep_group_history after insert or update on public.activity for each row execute function public.keep_group_history();
insert into public.group_history (group_id, user_id, day, category, count)
  select m.group_id, a.user_id, a.day, a.category, a.count from public.activity a
  join public.members m on m.user_id = a.user_id and m.status = 'active' and a.day >= m.joined_at::date
  on conflict do nothing;

drop function if exists public.group_board(uuid, text, date);
create function public.group_board(p_group uuid, p_category text, p_from date)
returns table (user_id uuid, name text, total bigint, is_me boolean, role text, place bigint, hidden boolean, group_total bigint)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_member(p_group);
  return query
  with s as (
    select m.user_id as uid, p.name as nm, m.role as rl, p_category = any(p.hidden) as hid, coalesce(sum(a.count), 0)::bigint as tot
    from members m join profiles p on p.id = m.user_id
    left join activity a on a.user_id = m.user_id and a.category = p_category and a.day >= greatest(p_from, current_date - 31, m.joined_at::date)
    where m.group_id = p_group and m.status = 'active' group by m.user_id, p.name, m.role, p.hidden)
  select s.uid, s.nm, case when s.hid and s.uid <> auth.uid() then null else s.tot end, s.uid = auth.uid(), s.rl,
    rank() over (order by s.tot desc), s.hid, (sum(s.tot) over ())::bigint
  from s order by s.tot desc, s.nm;
end $$;

drop function if exists public.public_board(text, text, date);
create function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint, country text, hidden boolean)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, f.name, p.district, p.country, p_category = any(f.hidden) as hid,
      coalesce(sum(a.count), 0)::bigint as total
    from public_players p join profiles f on f.id = p.user_id
    left join activity a on a.user_id = p.user_id and a.category = p_category and a.day >= greatest(p_from, current_date - 31, p.joined)
    where (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))
      and (p.user_id = auth.uid() or (select count(*) from reports r where r.target = p.user_id) < 5)
    group by p.user_id, f.name, p.district, p.country, f.hidden),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s)
  select r.user_id, r.name, r.district, case when r.hid and r.user_id <> auth.uid() then null else r.total end,
    r.user_id = auth.uid(), r.place, r.country, r.hid from ranked r
  where r.place <= 50 or r.user_id = auth.uid() order by r.place, r.name limit 60
$$;

-- Every group and family is ranked. A group's place is its admin's district and country.
drop function if exists public.group_ranking(boolean, text, text, date);
create function public.group_ranking(p_family boolean, p_scope text, p_category text, p_from date)
returns table (id uuid, name text, total bigint, members bigint, is_mine boolean, district text, country text, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  listed as (
    select g.id, g.name, p.district, p.country from groups g
    left join lateral (select pp.district, pp.country from members m join public_players pp on pp.user_id = m.user_id
      where m.group_id = g.id and m.role = 'admin' and m.status = 'active' order by m.joined_at limit 1) p on true
    where (g.type = 'family') = p_family and p_category = any(g.categories)
      and (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))),
  scores as (
    select l.id, l.name, l.district, l.country,
      coalesce((select sum(h.count)
        from group_history h where h.group_id = l.id and h.category = p_category and h.day >= greatest(p_from, current_date - 31)), 0)::bigint as total,
      count(distinct m.user_id) as members, bool_or(p_category = any(f.hidden)) as hid,
      exists (select 1 from members x where x.group_id = l.id and x.user_id = auth.uid() and x.status = 'active') as mine
    from listed l join members m on m.group_id = l.id and m.status = 'active' join profiles f on f.id = m.user_id
    group by l.id, l.name, l.district, l.country),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s)
  -- A group of one would give away that person's hidden number.
  select r.id, r.name, case when r.members = 1 and r.hid and not r.mine then null else r.total end, r.members, r.mine, r.district, r.country, r.place
  from ranked r order by r.place, r.name limit 50
$$;

revoke execute on function public.set_hidden(text[]), public.group_board(uuid, text, date), public.public_board(text, text, date), public.group_ranking(boolean, text, text, date) from public, anon;
grant execute on function public.set_hidden(text[]), public.group_board(uuid, text, date), public.public_board(text, text, date), public.group_ranking(boolean, text, text, date) to authenticated;

-- Friends: send a request, accept or decline it, remove a friend.
alter table public.profiles add column if not exists friend_code text unique;
create table if not exists public.friendships (
  requester uuid not null references public.profiles(id) on delete cascade,
  addressee uuid not null references public.profiles(id) on delete cascade,
  accepted boolean not null default false, created_at timestamptz not null default now(),
  primary key (requester, addressee), check (requester <> addressee));
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
alter table public.friendships enable row level security;

create or replace function public.my_friend_code() returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update profiles set friend_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) where id = auth.uid() and friend_code is null;
  return (select friend_code from profiles where id = auth.uid());
end $$;

create or replace function public.request_friend(p_user uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare n text; begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Enter your name first'; end if;
  if p_user = auth.uid() then raise exception 'That is your own code'; end if;
  select name into n from profiles where id = p_user;
  if n is null then raise exception 'No one found'; end if;
  update friendships set accepted = true where requester = p_user and addressee = auth.uid();
  if found then return n; end if;
  if (select count(*) from friendships where requester = auth.uid() and not accepted) >= 100 then raise exception 'Too many requests are waiting'; end if;
  insert into friendships (requester, addressee) values (auth.uid(), p_user) on conflict do nothing;
  return n;
end $$;

create or replace function public.request_friend_code(p_code text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid; begin
  select id into u from profiles where friend_code = upper(trim(p_code));
  if u is null then raise exception 'No one has that code'; end if;
  return request_friend(u);
end $$;

create or replace function public.answer_friend(p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_accept then update friendships set accepted = true where requester = p_user and addressee = auth.uid();
  else delete from friendships where requester = p_user and addressee = auth.uid() and not accepted; end if;
end $$;

create or replace function public.remove_friend(p_user uuid) returns void language sql security definer set search_path = public, pg_temp as $$
  delete from friendships where (requester = auth.uid() and addressee = p_user) or (requester = p_user and addressee = auth.uid())
$$;

create or replace function public.my_friends() returns table (user_id uuid, name text, state text) language sql security definer set search_path = public, pg_temp as $$
  select p.id, p.name, case when f.accepted then 'friend' when f.requester = auth.uid() then 'sent' else 'received' end
  from friendships f join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee) order by f.created_at
$$;

create or replace function public.friend_board(p_category text, p_from date)
returns table (user_id uuid, name text, total bigint, is_me boolean, place bigint, hidden boolean)
language sql security definer set search_path = public, pg_temp as $$
  with people as (
    select auth.uid() as uid
    union select case when f.requester = auth.uid() then f.addressee else f.requester end from friendships f
      where f.accepted and auth.uid() in (f.requester, f.addressee)),
  s as (
    select p.id as uid, p.name as nm, p_category = any(p.hidden) as hid, coalesce(sum(a.count), 0)::bigint as tot
    from people x join profiles p on p.id = x.uid
    left join activity a on a.user_id = p.id and a.category = p_category and a.day >= greatest(p_from, current_date - 31)
    group by p.id, p.name, p.hidden),
  ranked as (select s.*, rank() over (order by s.tot desc) as pl from s)
  select r.uid, r.nm, case when r.hid and r.uid <> auth.uid() then null else r.tot end, r.uid = auth.uid(), r.pl, r.hid
  from ranked r order by r.pl, r.nm
$$;

revoke execute on function public.my_friend_code(), public.request_friend(uuid), public.request_friend_code(text), public.answer_friend(uuid, boolean), public.remove_friend(uuid), public.my_friends(), public.friend_board(text, date) from public, anon;
grant execute on function public.my_friend_code(), public.request_friend(uuid), public.request_friend_code(text), public.answer_friend(uuid, boolean), public.remove_friend(uuid), public.my_friends(), public.friend_board(text, date) to authenticated;

-- Finding groups, inviting friends, and removals that stay.
-- Any group can be found and its code seen. "Who can join" decides whether the admin approves first.
create table if not exists public.group_invites (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (group_id, user_id));
create table if not exists public.group_removed (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, primary key (group_id, user_id));
alter table public.group_invites enable row level security;
alter table public.group_removed enable row level security;

-- With no search text this is the suggestion list: friends' groups first, then nearby, then biggest.
drop function if exists public.search_groups(text);
create function public.search_groups(p_query text)
returns table (id uuid, name text, type text, code text, members bigint, friends bigint, district text, approval boolean)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  mine as (select case when f.requester = auth.uid() then f.addressee else f.requester end as uid from friendships f
    where f.accepted and auth.uid() in (f.requester, f.addressee))
  select g.id, g.name, g.type, g.code,
    (select count(*) from members m where m.group_id = g.id and m.status = 'active') as members,
    (select count(*) from members m where m.group_id = g.id and m.status = 'active' and m.user_id in (select uid from mine)) as friends,
    p.district, g.approval
  from groups g
  left join lateral (select pp.district, pp.country from members m join public_players pp on pp.user_id = m.user_id
    where m.group_id = g.id and m.role = 'admin' and m.status = 'active' order by m.joined_at limit 1) p on true
  where exists (select 1 from profiles where profiles.id = auth.uid())
    and (trim(p_query) = '' or position(lower(trim(p_query)) in lower(g.name)) > 0)
    and not exists (select 1 from members m where m.group_id = g.id and m.user_id = auth.uid())
    and not exists (select 1 from group_removed r where r.group_id = g.id and r.user_id = auth.uid())
  order by friends desc,
    coalesce(p.country = (select country from me) and p.district = (select district from me), false) desc,
    coalesce(p.country = (select country from me), false) desc, members desc, g.name
  limit 20
$$;

create or replace function public.join_group(p_code text) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare g groups; begin
  select * into g from groups where code = upper(trim(p_code)) for update;
  if g.id is null then raise exception 'No group has that code'; end if;
  if exists (select 1 from members where group_id = g.id and user_id = auth.uid()) then return g.id; end if;
  if exists (select 1 from group_removed where group_id = g.id and user_id = auth.uid()) then raise exception 'The admin removed you from this group'; end if;
  if (select count(*) from members where user_id = auth.uid()) >= 1 then raise exception 'You can be in only one group. Leave it first.'; end if;
  if (select count(*) from members where group_id = g.id) >= member_limit(g.id) then raise exception 'This group is full'; end if;
  insert into members (group_id, user_id, status) values (g.id, auth.uid(), case when g.approval then 'pending' else 'active' end);
  delete from group_invites where group_id = g.id and user_id = auth.uid();
  return g.id;
end $$;

-- Any member can invite a friend. Only the admin can bring back someone who was removed.
create or replace function public.invite_friend(p_group uuid, p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r text; begin
  r := need_member(p_group);
  if not exists (select 1 from friendships f where f.accepted
    and ((f.requester = auth.uid() and f.addressee = p_user) or (f.requester = p_user and f.addressee = auth.uid()))) then raise exception 'You can invite friends only'; end if;
  if exists (select 1 from members where group_id = p_group and user_id = p_user) then raise exception 'Already in this group'; end if;
  if r = 'admin' then delete from group_removed where group_id = p_group and user_id = p_user;
  elsif exists (select 1 from group_removed where group_id = p_group and user_id = p_user) then raise exception 'Only the admin can invite this person again'; end if;
  insert into group_invites (group_id, user_id, invited_by) values (p_group, p_user, auth.uid())
    on conflict (group_id, user_id) do update set invited_by = excluded.invited_by where r = 'admin';
end $$;

create or replace function public.my_invites() returns table (group_id uuid, name text, type text, by_name text)
language sql security definer set search_path = public, pg_temp as $$
  select g.id, g.name, g.type, p.name from group_invites i join groups g on g.id = i.group_id join profiles p on p.id = i.invited_by
  where i.user_id = auth.uid()
    and exists (select 1 from members m where m.group_id = i.group_id and m.user_id = i.invited_by and m.status = 'active')
  order by i.created_at
$$;

create or replace function public.answer_invite(p_group uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare g groups; who uuid; boss boolean; begin
  select * into g from groups where id = p_group for update;
  select invited_by into who from group_invites where group_id = p_group and user_id = auth.uid();
  delete from group_invites where group_id = p_group and user_id = auth.uid();
  if not p_accept then return; end if;
  if who is null or not exists (select 1 from members where group_id = p_group and user_id = who and status = 'active')
    or exists (select 1 from group_removed where group_id = p_group and user_id = auth.uid()) then raise exception 'This invite is no longer valid'; end if;
  if (select count(*) from members where user_id = auth.uid()) >= 1 then raise exception 'You can be in only one group. Leave it first.'; end if;
  if (select count(*) from members where group_id = p_group) >= member_limit(p_group) then raise exception 'This group is full'; end if;
  boss := exists (select 1 from members where group_id = p_group and user_id = who and role = 'admin');
  insert into members (group_id, user_id, status) values (p_group, auth.uid(), case when g.approval and not boss then 'pending' else 'active' end)
    on conflict do nothing;
end $$;

-- Accept a request, or remove a member or request. A removed member cannot rejoin with the code.
create or replace function public.decide_member(p_group uuid, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  if p_user = auth.uid() then raise exception 'Use Leave group for yourself'; end if;
  if p_accept then update members set status = 'active' where group_id = p_group and user_id = p_user;
  else
    insert into group_removed (group_id, user_id) select group_id, user_id from members
      where group_id = p_group and user_id = p_user and role <> 'admin' and status = 'active' on conflict do nothing;
    delete from members where group_id = p_group and user_id = p_user and role <> 'admin';
  end if;
end $$;

revoke execute on function public.search_groups(text), public.join_group(text), public.invite_friend(uuid, uuid), public.my_invites(), public.answer_invite(uuid, boolean), public.decide_member(uuid, uuid, boolean) from public, anon;
grant execute on function public.search_groups(text), public.join_group(text), public.invite_friend(uuid, uuid), public.my_invites(), public.answer_invite(uuid, boolean), public.decide_member(uuid, uuid, boolean) to authenticated;

-- One group's record, for anyone who taps it in a ranking: totals only, never member names or the code.
-- A person, or a group's admin, can hide the best-month record from others, and show it again, at any time.
alter table public.profiles add column if not exists show_record boolean not null default true;
alter table public.groups add column if not exists show_record boolean not null default true;
create or replace function public.set_record_shown(p_show boolean) returns void language sql security definer set search_path = public, pg_temp as $$
  update profiles set show_record = p_show where id = auth.uid()
$$;
create or replace function public.set_group_record_shown(p_group uuid, p_show boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  update groups set show_record = p_show where id = p_group;
end $$;
revoke execute on function public.set_record_shown(boolean), public.set_group_record_shown(uuid, boolean) from public, anon;
grant execute on function public.set_record_shown(boolean), public.set_group_record_shown(uuid, boolean) to authenticated;

drop function if exists public.group_record(uuid, date);
create function public.group_record(p_group uuid, p_month date)
returns table (name text, members bigint, since date, category text, this_month bigint, best bigint, best_month date, total bigint, code text, approval boolean, joined boolean, shown boolean, admin boolean)
language sql security definer set search_path = public, pg_temp as $$
  with g as (select * from groups where id = p_group and exists (select 1 from profiles where profiles.id = auth.uid())),
  crowd as (select count(*) as n from members where group_id = p_group and status = 'active'),
  monthly as (
    select h.category, date_trunc('month', h.day)::date as month,
      sum(h.count)::bigint as total
    from group_history h where h.group_id = p_group group by 1, 2),
  lines as (
    select c.category, c.ord,
      (select n from crowd) = 1 and exists (select 1 from members m join profiles f on f.id = m.user_id
        where m.group_id = p_group and m.status = 'active' and c.category = any(f.hidden))
        and not exists (select 1 from members x where x.group_id = p_group and x.user_id = auth.uid()) as secret,
      not g.show_record and not exists (select 1 from members x where x.group_id = p_group and x.user_id = auth.uid() and x.status = 'active') as closed
    from g, unnest(g.categories) with ordinality as c(category, ord))
  select g.name, (select n from crowd), g.created_at::date, l.category,
    case when l.secret then null else coalesce((select m.total from monthly m where m.category = l.category and m.month = date_trunc('month', now() at time zone 'Asia/Dhaka')::date), 0) end,
    case when l.secret or l.closed then null else coalesce((select max(m.total) from monthly m where m.category = l.category), 0) end,
    case when l.secret or l.closed then null else (select m.month from monthly m where m.category = l.category and m.total > 0 order by m.total desc, m.month desc limit 1) end,
    case when l.secret or l.closed then null else coalesce((select sum(m.total) from monthly m where m.category = l.category), 0)::bigint end,
    g.code, g.approval, exists (select 1 from members x where x.group_id = g.id and x.user_id = auth.uid()),
    g.show_record, exists (select 1 from members x where x.group_id = g.id and x.user_id = auth.uid() and x.role = 'admin')
  from g, lines l order by l.ord
$$;
revoke execute on function public.group_record(uuid, date), public.keep_group_history() from public, anon;
grant execute on function public.group_record(uuid, date) to authenticated;

-- One person's record. This month and the best month are shown to others; the lifetime total only to that person.
drop function if exists public.person_record(uuid, date);
create function public.person_record(p_user uuid, p_month date)
returns table (name text, category text, this_month bigint, best bigint, best_month date, total bigint, shown boolean)
language sql security definer set search_path = public, pg_temp as $$
  with who as (select f.id, f.name, f.hidden, f.show_record, coalesce(p.joined, current_date) as joined from profiles f
    left join public_players p on p.user_id = f.id
    where f.id = p_user and exists (select 1 from profiles where profiles.id = auth.uid())),
  capped as (
    select a.category, a.day, a.count as n
    from activity a where a.user_id = p_user),
  monthly as (
    select c.category, date_trunc('month', c.day)::date as month, sum(c.n)::bigint as total
    from capped c, who w where c.day >= w.joined or w.id = auth.uid() group by 1, 2),
  cats as (select c.category, c.ord from unnest(array['istighfar','durood','zikr','quran','ayahs']) with ordinality as c(category, ord))
  select w.name, c.category,
    case when w.id <> auth.uid() and c.category = any(w.hidden) then null else coalesce((select m.total from monthly m where m.category = c.category and m.month = case when w.id = auth.uid() then date_trunc('month', p_month)::date else date_trunc('month', now() at time zone 'Asia/Dhaka')::date end), 0) end,
    case when w.id <> auth.uid() and (c.category = any(w.hidden) or not w.show_record) then null else coalesce((select max(m.total) from monthly m where m.category = c.category), 0) end,
    case when w.id <> auth.uid() and (c.category = any(w.hidden) or not w.show_record) then null else (select m.month from monthly m where m.category = c.category and m.total > 0 order by m.total desc, m.month desc limit 1) end,
    case when w.id = auth.uid() then coalesce((select sum(x.n) from capped x where x.category = c.category), 0)::bigint end,
    w.show_record
  from who w, cats c order by c.ord
$$;
revoke execute on function public.person_record(uuid, date) from public, anon;
grant execute on function public.person_record(uuid, date) to authenticated;

-- Friday tournament, for groups only: Thursday 6 pm to Friday 6 pm, Bangladesh time.
create table if not exists public.tournament_entries (
  week date not null, group_id uuid not null references public.groups(id) on delete cascade,
  joined_at timestamptz not null default now(), primary key (week, group_id));
-- Only what is counted while the tournament is open and after the group joined.
create table if not exists public.tournament_scores (
  week date not null, group_id uuid not null, user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null, count int not null, primary key (week, group_id, user_id, category),
  foreign key (week, group_id) references public.tournament_entries(week, group_id) on delete cascade);
alter table public.tournament_entries enable row level security;
alter table public.tournament_scores enable row level security;

create or replace function public.tournament_clock() returns timestamp language sql stable set search_path = public, pg_temp as $$
  select now() at time zone 'Asia/Dhaka'
$$;
-- The Friday of the tournament that is running or comes next, and whether it is open now.
create or replace function public.tournament_window() returns table (week date, open boolean, done date)
language sql stable security definer set search_path = public, pg_temp as $$
  with c as (select tournament_clock() as t),
  f as (select t, t::date + ((5 - extract(dow from t)::int + 7) % 7) as fri from c),
  w as (select t, case when t >= fri + time '18:00' then fri + 7 else fri end as week from f)
  select w.week, w.t >= (w.week - 1) + time '18:00', w.week - 7 from w
$$;

create or replace function public.keep_tournament_score() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare w date; live boolean; d int; begin
  select t.week, t.open into w, live from tournament_window() t;
  if not live or new.day < w - 1 or new.day > w or new.category not in ('istighfar','durood','zikr') then return new; end if;
  d := new.count - (case when tg_op = 'UPDATE' then old.count else 0 end);
  if d = 0 then return new; end if;
  insert into tournament_scores as s (week, group_id, user_id, category, count)
  select w, e.group_id, new.user_id, new.category, d from tournament_entries e
    join members m on m.group_id = e.group_id and m.user_id = new.user_id and m.status = 'active' where e.week = w
  on conflict (week, group_id, user_id, category) do update set count = s.count + excluded.count;
  return new;
end $$;
drop trigger if exists keep_tournament_score on public.activity;
create trigger keep_tournament_score after insert or update on public.activity for each row execute function public.keep_tournament_score();

create or replace function public.tournament_state()
returns table (week date, open boolean, done date, kahf boolean)
language sql security definer set search_path = public, pg_temp as $$
  select t.week, t.open, t.done,
    exists (select 1 from tournament_scores s where s.week = t.week and s.user_id = auth.uid() and s.category = 'kahf' and s.count > 0)
  from tournament_window() t
$$;

create or replace function public.join_tournament(p_group uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare w date; live boolean; begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  select t.week, t.open into w, live from tournament_window() t;
  if not live then raise exception 'The tournament opens Thursday at 6 pm'; end if;
  insert into tournament_entries (week, group_id) values (w, p_group) on conflict do nothing;
end $$;

-- "I recited Surah Al-Kahf", for every group of yours that joined.
create or replace function public.set_kahf(p_done boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare w date; live boolean; begin
  select t.week, t.open into w, live from tournament_window() t;
  if not live then raise exception 'The tournament opens Thursday at 6 pm'; end if;
  insert into tournament_scores (week, group_id, user_id, category, count)
  select w, e.group_id, auth.uid(), 'kahf', case when p_done then 1 else 0 end from tournament_entries e
    join members m on m.group_id = e.group_id and m.user_id = auth.uid() and m.status = 'active' where e.week = w
  on conflict (week, group_id, user_id, category) do update set count = excluded.count;
  if not found then raise exception 'None of your groups has joined yet'; end if;
end $$;

-- Points: 1 for each istighfar, durood or zikr (no limit), 100 for each member who recited Al-Kahf.
create or replace function public.tournament_places(p_week date)
returns table (group_id uuid, points bigint, kahf bigint, place bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with p as (
    select e.group_id as gid,
      coalesce(sum(case when s.category = 'kahf' then least(s.count, 1) * 100 else greatest(s.count, 0) end), 0)::bigint as pts,
      count(*) filter (where s.category = 'kahf' and s.count > 0) as k
    from tournament_entries e left join tournament_scores s on s.week = e.week and s.group_id = e.group_id
    where e.week = p_week group by e.group_id)
  select gid, pts, k, rank() over (order by pts desc) from p
$$;

create or replace function public.tournament_board(p_week date)
returns table (group_id uuid, name text, points bigint, kahf bigint, place bigint, is_mine boolean)
language sql security definer set search_path = public, pg_temp as $$
  with r as (
    select p.group_id, g.name, p.points, p.kahf, p.place,
      exists (select 1 from members m where m.group_id = p.group_id and m.user_id = auth.uid() and m.status = 'active') as mine
    from tournament_places(p_week) p join groups g on g.id = p.group_id)
  select * from r where r.place <= 20 or r.mine order by r.place, r.name limit 60
$$;

-- A group's 1st, 2nd and 3rd places in finished tournaments.
create or replace function public.tournament_badges(p_group uuid) returns table (week date, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  select e.week, p.place from tournament_entries e cross join lateral tournament_places(e.week) p, tournament_window() t
  where e.group_id = p_group and p.group_id = e.group_id and e.week <= t.done and p.place <= 3 and p.points > 0
  order by e.week desc
$$;

revoke execute on function public.tournament_clock(), public.tournament_window(), public.keep_tournament_score(), public.tournament_places(date) from public, anon, authenticated;
revoke execute on function public.tournament_state(), public.join_tournament(uuid), public.set_kahf(boolean), public.tournament_board(date), public.tournament_badges(uuid) from public, anon;
grant execute on function public.tournament_state(), public.join_tournament(uuid), public.set_kahf(boolean), public.tournament_board(date), public.tournament_badges(uuid) to authenticated;

-- One kind of group. Family, friends or community is a label inside it, each group has a
-- short description, and a level that grows with what its members count.
alter table public.groups add column if not exists description text not null default '';

-- 1 point for each dhikr or ayah, 10 for a Quran page, since the group opened.
create or replace function public.group_points(p_group uuid) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(case when category = 'quran' then count * 10 else count end), 0)::bigint from group_history where group_id = p_group
$$;
-- Level L starts at 500 x L x (L-1) points: 1,000 for level 2, 3,000 for level 3, 10,000 for level 5. 50 is the highest.
create or replace function public.points_level(p bigint) returns int language sql immutable set search_path = public, pg_temp as $$
  select least(50, floor((1 + sqrt(1 + greatest(p, 0) / 125.0)) / 2))::int
$$;

create or replace function public.group_cards(p_ids uuid[])
returns table (id uuid, name text, type text, description text, level int, points bigint, members bigint, approval boolean, district text)
language sql security definer set search_path = public, pg_temp as $$
  -- Outsiders get the level only: the exact total follows the group's own record setting.
  select g.id, g.name, g.type, g.description, points_level(x.pts),
    case when exists (select 1 from members m where m.group_id = g.id and m.user_id = auth.uid() and m.status = 'active') then x.pts end,
    (select count(*) from members m where m.group_id = g.id and m.status = 'active'), g.approval, a.district
  from groups g
  cross join lateral (select group_points(g.id) as pts) x
  left join lateral (select pp.district from members m join public_players pp on pp.user_id = m.user_id
    where m.group_id = g.id and m.role = 'admin' and m.status = 'active' order by m.joined_at limit 1) a on true
  where g.id = any(p_ids[1:60]) and exists (select 1 from profiles where profiles.id = auth.uid())
$$;

create or replace function public.set_group_info(p_group uuid, p_type text, p_description text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  if p_type not in ('family','friends','community') then raise exception 'Unknown group type'; end if;
  update groups set type = p_type, description = left(trim(coalesce(p_description, '')), 150) where id = p_group;
end $$;

-- Every group in one ranking. p_type '' means all types. (group_ranking stays for older app versions.)
create or replace function public.group_ranks(p_type text, p_scope text, p_category text, p_from date)
returns table (id uuid, name text, total bigint, members bigint, is_mine boolean, district text, country text, place bigint, type text, level int)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  listed as (
    select g.id, g.name, g.type, p.district, p.country from groups g
    left join lateral (select pp.district, pp.country from members m join public_players pp on pp.user_id = m.user_id
      where m.group_id = g.id and m.role = 'admin' and m.status = 'active' order by m.joined_at limit 1) p on true
    where (p_type = '' or g.type = p_type) and p_category = any(g.categories)
      and (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))),
  scores as (
    select l.id, l.name, l.type, l.district, l.country,
      coalesce((select sum(h.count)
        from group_history h where h.group_id = l.id and h.category = p_category and h.day >= greatest(p_from, current_date - 31)), 0)::bigint as total,
      count(distinct m.user_id) as members, bool_or(p_category = any(f.hidden)) as hid,
      exists (select 1 from members x where x.group_id = l.id and x.user_id = auth.uid() and x.status = 'active') as mine
    from listed l join members m on m.group_id = l.id and m.status = 'active' join profiles f on f.id = m.user_id
    group by l.id, l.name, l.type, l.district, l.country),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s),
  top as (select * from ranked order by place, name limit 50)
  -- A group of one would give away that person's hidden number.
  select r.id, r.name, case when r.members = 1 and r.hid and not r.mine then null else r.total end, r.members, r.mine, r.district, r.country, r.place,
    r.type, points_level(group_points(r.id))
  from top r order by r.place, r.name
$$;

revoke execute on function public.group_points(uuid), public.points_level(bigint) from public, anon, authenticated;
revoke execute on function public.group_cards(uuid[]), public.set_group_info(uuid, text, text), public.group_ranks(text, text, text, date) from public, anon;
grant execute on function public.group_cards(uuid[]), public.set_group_info(uuid, text, text), public.group_ranks(text, text, text, date) to authenticated;

-- Group chat. Bad words are replaced by *** before a message is stored, so nobody ever receives them.
-- To block another word later: insert into banned_words (word) values ('...') on conflict do nothing;
-- (lower-case letters only; stem = true also blocks longer words that start with it).
create table if not exists public.banned_words (word text primary key, stem boolean not null default false);
alter table public.banned_words enable row level security;
insert into public.banned_words (word, stem) values
  ('fuck', true), ('fuk', false), ('fucker', true), ('motherfuck', true), ('shit', false), ('bullshit', false), ('bitch', true), ('asshole', true), ('ass', false),
  ('bastard', true), ('dick', false), ('pussy', false), ('cunt', false), ('slut', false), ('whore', false), ('porn', true), ('sex', false), ('sexy', false), ('wtf', false), ('stfu', false),
  ('চুদি', false), ('চুদা', false), ('চোদা', false), ('চোদন', false), ('চুদির', false), ('চোদনা', false), ('মাদারচোদ', true), ('বাইনচোদ', true), ('বোকাচোদা', true), ('খানকি', true), ('খানকির', true),
  ('মাগি', false), ('মাগী', false), ('বাল', false), ('বালের', false), ('হারামি', true), ('হারামজাদা', true), ('হারামজাদি', true), ('শুয়োর', true), ('শুয়োরের', true), ('কুত্তা', false), ('কুত্তার', false),
  ('গুদ', false), ('ভোদা', true), ('ল্যাওড়া', true), ('রান্ডি', true), ('ফাক', false),
  ('chudi', false), ('chuda', false), ('choda', false), ('chodon', false), ('chudir', false), ('chodna', false), ('madarchod', true), ('mc', false), ('bainchod', true), ('bokachoda', true), ('bc', false),
  ('khanki', true), ('magi', false), ('bal', false), ('baler', false), ('harami', true), ('haramjada', true), ('haramjadi', true), ('suar', false), ('shuorer', false), ('kutta', false), ('kuttar', false),
  ('voda', false), ('bhoda', false), ('lawra', true), ('randi', true), ('chutiya', true), ('gandu', true)
on conflict (word) do nothing;

-- One word as it is compared: lower case, without hidden characters or dots and dashes put between letters.
create or replace function public.plain_word(p text) returns text language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(translate(
    regexp_replace(regexp_replace(lower(normalize(p, nfc)), '[' || chr(8203) || chr(8204) || chr(8205) || chr(65279) || ']', '', 'g'),
      '^[[:punct:]।॥]+|[[:punct:]।॥]+$', '', 'g'),
    '013@$!', 'oieasi'), '[[:punct:]।॥]', '', 'g')
$$;
create or replace function public.is_banned(p text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p, '') <> '' and exists (select 1 from banned_words b
    -- Stretched letters count as the same word: fuuuck.
    where p ~ ('^' || regexp_replace(normalize(b.word, nfc), '(.)', '\1+', 'g') || case when b.stem then '' else '$' end))
$$;
create or replace function public.clean_text(p text) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare out text := ''; part text; run text; begin
  -- Letters typed one by one with spaces between them.
  for run in select m[2] from regexp_matches(p, '(^|\s)([A-Za-z](?: +[A-Za-z]){2,})(?=\s|$)', 'g') m loop
    if is_banned(plain_word(replace(run, ' ', ''))) then p := replace(p, run, '***'); end if;
  end loop;
  for part in select m[1] from regexp_matches(p, '(\s+|\S+)', 'g') m loop
    out := out || case when part !~ '^\s' and is_banned(plain_word(part)) then '***' else part end;
  end loop;
  return out;
end $$;

create table if not exists public.group_messages (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null, created_at timestamptz not null default clock_timestamp());
create index if not exists group_messages_latest on public.group_messages (group_id, id desc);
create table if not exists public.message_reports (
  message_id bigint not null references public.group_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, primary key (message_id, user_id));
alter table public.group_messages enable row level security;
alter table public.message_reports enable row level security;

create or replace function public.send_message(p_group uuid, p_body text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare body text := trim(coalesce(p_body, '')); begin
  perform need_member(p_group);
  if body = '' then return; end if;
  if char_length(body) > 500 then raise exception 'Message is too long'; end if;
  if (select count(*) from group_messages where user_id = auth.uid() and created_at > clock_timestamp() - interval '1 minute') >= 20
    then raise exception 'Too many messages. Wait a minute.'; end if;
  insert into group_messages (group_id, user_id, body) values (p_group, auth.uid(), clean_text(body));
  delete from group_messages where group_id = p_group and created_at < now() - interval '90 days';
end $$;
-- The latest 100 messages. Three reports hide a message from everyone but its writer.
create or replace function public.group_chat(p_group uuid)
returns table (id bigint, user_id uuid, name text, body text, sent_at timestamptz, is_me boolean, can_delete boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
declare boss boolean; begin
  boss := need_member(p_group) = 'admin';
  return query select * from (
    select g.id, g.user_id, clean_text(p.name), g.body, g.created_at, g.user_id = auth.uid(), boss or g.user_id = auth.uid()
    from group_messages g join profiles p on p.id = g.user_id
    where g.group_id = p_group and (g.user_id = auth.uid() or (select count(*) from message_reports r where r.message_id = g.id) < 3)
    order by g.id desc limit 100) x order by 1;
end $$;
create or replace function public.delete_message(p_id bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m group_messages; begin
  select * into m from group_messages where group_messages.id = p_id;
  if not found then return; end if;
  if need_member(m.group_id) <> 'admin' and m.user_id <> auth.uid() then raise exception 'Admins only'; end if;
  delete from group_messages where group_messages.id = p_id;
end $$;
create or replace function public.report_message(p_id bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare g uuid; begin
  select group_id into g from group_messages where group_messages.id = p_id;
  if not found then return; end if;
  perform need_member(g);
  insert into message_reports (message_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

revoke execute on function public.plain_word(text), public.is_banned(text), public.clean_text(text) from public, anon, authenticated;
revoke execute on function public.send_message(uuid, text), public.group_chat(uuid), public.delete_message(bigint), public.report_message(bigint) from public, anon;
grant execute on function public.send_message(uuid, text), public.group_chat(uuid), public.delete_message(bigint), public.report_message(bigint) to authenticated;

-- Accounts: guests (anonymous sign-in) and Google. A guest account unused for 90 days is deleted.
alter table public.profiles add column if not exists last_seen timestamptz not null default now();
-- The app saves the name every time it opens, so this marks the account as in use. Older app builds do the same.
create or replace function public.mark_seen() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin new.last_seen := clock_timestamp(); return new; end $$;
drop trigger if exists profiles_seen on public.profiles;
create trigger profiles_seen before insert or update on public.profiles for each row execute function public.mark_seen();

create table if not exists public.housekeeping (id boolean primary key default true check (id), cleaned date not null);
alter table public.housekeeping enable row level security;
-- Deletes only guests (never Google accounts). Groups keep an admin, and empty groups go away.
create or replace function public.delete_idle_guests() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare ids uuid[]; gids uuid[]; g uuid; begin
  select coalesce(array_agg(p.id), '{}') into ids from (
    select p.id from profiles p join auth.users u on u.id = p.id
    where u.is_anonymous and p.last_seen < now() - interval '90 days' limit 200) p;
  if cardinality(ids) = 0 then return 0; end if;
  select coalesce(array_agg(distinct group_id), '{}') into gids from members where user_id = any(ids);
  delete from auth.users where id = any(ids);
  foreach g in array gids loop
    if not exists (select 1 from members where group_id = g and status = 'active') then delete from groups where id = g;
    elsif not exists (select 1 from members where group_id = g and role = 'admin' and status = 'active') then
      update members set role = 'admin' where group_id = g and user_id =
        (select user_id from members where group_id = g and status = 'active' order by joined_at limit 1);
    end if;
  end loop;
  return cardinality(ids);
end $$;

-- What a phone needs to carry on with an existing account. Also runs the guest clean-up, at most once a day.
create or replace function public.my_account() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare due boolean; begin
  if auth.uid() is null then return null; end if;
  update profiles set last_seen = now() where id = auth.uid();
  insert into housekeeping (cleaned) values (current_date)
    on conflict (id) do update set cleaned = excluded.cleaned where housekeeping.cleaned < excluded.cleaned
    returning true into due;
  if due then
    -- A failed clean-up must never stop someone from signing in.
    begin perform delete_idle_guests(); exception when others then raise warning 'guest clean-up: %', sqlerrm; end;
  end if;
  return (select jsonb_build_object('name', p.name, 'hidden', p.hidden,
      'country', (select country from public_players where user_id = p.id),
      'district', (select district from public_players where user_id = p.id),
      'activity', coalesce((select jsonb_agg(jsonb_build_object('day', a.day, 'category', a.category, 'count', a.count))
        from activity a where a.user_id = p.id and a.count > 0 and a.day > current_date - 400), '[]'::jsonb))
    from profiles p where p.id = auth.uid());
end $$;
revoke execute on function public.mark_seen(), public.delete_idle_guests(), public.my_account() from public, anon, authenticated;
grant execute on function public.my_account() to authenticated;

-- Friday Challenge points: dhikr 1 each, an ayah 10, a Quran page 100 (reading entered both ways counts once,
-- by the larger), Surah Al-Kahf 2000.
create or replace function public.keep_tournament_score() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare w date; live boolean; d int; begin
  select t.week, t.open into w, live from tournament_window() t;
  if not live or new.day < w - 1 or new.day > w or new.category not in ('istighfar','durood','zikr','quran','ayahs') then return new; end if;
  d := new.count - (case when tg_op = 'UPDATE' then old.count else 0 end);
  if d = 0 then return new; end if;
  insert into tournament_scores as s (week, group_id, user_id, category, count)
  select w, e.group_id, new.user_id, new.category, d from tournament_entries e
    join members m on m.group_id = e.group_id and m.user_id = new.user_id and m.status = 'active' where e.week = w
  on conflict (week, group_id, user_id, category) do update set count = s.count + excluded.count;
  return new;
end $$;

create or replace function public.tournament_places(p_week date)
returns table (group_id uuid, points bigint, kahf bigint, place bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with person as (
    select s.group_id as gid, s.user_id,
      coalesce(sum(greatest(s.count, 0)) filter (where s.category in ('istighfar','durood','zikr')), 0)
      + greatest(coalesce(sum(greatest(s.count, 0)) filter (where s.category = 'quran'), 0) * 100,
                 coalesce(sum(greatest(s.count, 0)) filter (where s.category = 'ayahs'), 0) * 10)
      + coalesce(max(least(s.count, 1)) filter (where s.category = 'kahf'), 0) * 2000 as pts,
      coalesce(max(s.count) filter (where s.category = 'kahf'), 0) > 0 as read_kahf
    from tournament_scores s where s.week = p_week group by s.group_id, s.user_id),
  p as (
    select e.group_id as gid, coalesce(sum(x.pts), 0)::bigint as pts, count(*) filter (where x.read_kahf) as k
    from tournament_entries e left join person x on x.gid = e.group_id where e.week = p_week group by e.group_id)
  select gid, pts, k, rank() over (order by pts desc) from p
$$;
revoke execute on function public.keep_tournament_score(), public.tournament_places(date) from public, anon, authenticated;

-- A group takes 25 members, and 50 from level 5. Groups already larger keep everyone.
create or replace function public.member_limit(p_group uuid) returns int language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return case when points_level(group_points(p_group)) >= 5 then 50 else 25 end; end $$;

-- The Friday tournament has two divisions: up to 25 members and 26 to 50. A group's size is the most it had
-- while taking part, so removing members after they counted does not move it to the smaller division.
alter table public.tournament_entries add column if not exists size int not null default 0;
create or replace function public.join_tournament(p_group uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare w date; live boolean; begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  select t.week, t.open into w, live from tournament_window() t;
  if not live then raise exception 'The tournament opens Thursday at 6 pm'; end if;
  insert into tournament_entries (week, group_id, size)
  values (w, p_group, (select count(*) from members where group_id = p_group and status = 'active')) on conflict do nothing;
end $$;

create or replace function public.keep_tournament_score() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare w date; live boolean; d int; begin
  select t.week, t.open into w, live from tournament_window() t;
  if not live or new.day < w - 1 or new.day > w or new.category not in ('istighfar','durood','zikr','quran','ayahs') then return new; end if;
  d := new.count - (case when tg_op = 'UPDATE' then old.count else 0 end);
  if d = 0 then return new; end if;
  insert into tournament_scores as s (week, group_id, user_id, category, count)
  select w, e.group_id, new.user_id, new.category, d from tournament_entries e
    join members m on m.group_id = e.group_id and m.user_id = new.user_id and m.status = 'active' where e.week = w
  on conflict (week, group_id, user_id, category) do update set count = s.count + excluded.count;
  update tournament_entries e set size = greatest(e.size, (select count(*) from members x where x.group_id = e.group_id and x.status = 'active'))
    where e.week = w and exists (select 1 from members m where m.group_id = e.group_id and m.user_id = new.user_id and m.status = 'active');
  return new;
end $$;

-- Places are counted inside each division.
create or replace function public.tournament_ranks(p_week date)
returns table (group_id uuid, points bigint, kahf bigint, place bigint, big boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with t as (select p.group_id as gid, p.points as pts, p.kahf as k,
      greatest(e.size, (select count(distinct s.user_id) from tournament_scores s where s.week = p_week and s.group_id = p.group_id)) > 25 as big
    from tournament_places(p_week) p join tournament_entries e on e.week = p_week and e.group_id = p.group_id)
  select gid, pts, k, rank() over (partition by t.big order by pts desc), t.big from t
$$;

create or replace function public.tournament_divisions(p_week date)
returns table (group_id uuid, name text, points bigint, kahf bigint, place bigint, is_mine boolean, big boolean)
language sql security definer set search_path = public, pg_temp as $$
  with r as (
    select p.group_id, g.name, p.points, p.kahf, p.place,
      exists (select 1 from members m where m.group_id = p.group_id and m.user_id = auth.uid() and m.status = 'active') as mine, p.big
    from tournament_ranks(p_week) p join groups g on g.id = p.group_id)
  select * from r where r.place <= 20 or r.mine order by r.big, r.place, r.name limit 80
$$;

create or replace function public.tournament_badges(p_group uuid) returns table (week date, place bigint)
language sql security definer set search_path = public, pg_temp as $$
  select e.week, p.place from tournament_entries e cross join lateral tournament_ranks(e.week) p, tournament_window() t
  where e.group_id = p_group and p.group_id = e.group_id and e.week <= t.done and p.place <= 3 and p.points > 0
  order by e.week desc
$$;

revoke execute on function public.member_limit(uuid), public.keep_tournament_score(), public.tournament_ranks(date) from public, anon, authenticated;
revoke execute on function public.join_tournament(uuid), public.tournament_divisions(date), public.tournament_badges(uuid) from public, anon;
grant execute on function public.join_tournament(uuid), public.tournament_divisions(date), public.tournament_badges(uuid) to authenticated;

-- Renaming a group. Only its admin, and never to a name with a bad word.
create or replace function public.rename_group(p_group uuid, p_name text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  if char_length(n) not between 2 and 40 then raise exception 'A group name needs 2 to 40 letters'; end if;
  if clean_text(n) <> n then raise exception 'Please choose another name'; end if;
  update groups set name = n where id = p_group;
end $$;
revoke execute on function public.rename_group(uuid, text) from public, anon;
grant execute on function public.rename_group(uuid, text) to authenticated;

-- When a group reaches a new level, the chat says so once. The message has no writer: it is from the app.
alter table public.group_messages alter column user_id drop not null;
alter table public.groups add column if not exists told_level int;
update public.groups set told_level = public.points_level(public.group_points(id)) where told_level is null;
alter table public.groups alter column told_level set default 1;
create or replace function public.tell_level_up() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := points_level(group_points(new.group_id)); begin
  update groups set told_level = n where id = new.group_id and coalesce(told_level, 1) < n;
  if found then
    insert into group_messages (group_id, user_id, body) values (new.group_id, null,
      '🎉 মাশাআল্লাহ! আমাদের দল লেভেল ' || n || '-এ পৌঁছেছে। (Reached level ' || n || ')'
      || case when n = 5 then ' এখন থেকে ৫০ জন পর্যন্ত সদস্য নেওয়া যাবে।' else '' end);
  end if;
  return new;
end $$;
drop trigger if exists tell_level_up on public.group_history;
create trigger tell_level_up after insert or update on public.group_history for each row execute function public.tell_level_up();
revoke execute on function public.tell_level_up() from public, anon, authenticated;

create or replace function public.group_chat(p_group uuid)
returns table (id bigint, user_id uuid, name text, body text, sent_at timestamptz, is_me boolean, can_delete boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
declare boss boolean; begin
  boss := need_member(p_group) = 'admin';
  return query select * from (
    select g.id, g.user_id, case when g.user_id is null then 'DeenPartner' else clean_text(p.name) end, g.body, g.created_at,
      coalesce(g.user_id = auth.uid(), false), boss or coalesce(g.user_id = auth.uid(), false)
    from group_messages g left join profiles p on p.id = g.user_id
    where g.group_id = p_group and (g.user_id is null or g.user_id = auth.uid() or (select count(*) from message_reports r where r.message_id = g.id) < 3)
    order by g.id desc limit 100) x order by 1;
end $$;
create or replace function public.delete_message(p_id bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m group_messages; begin
  select * into m from group_messages where group_messages.id = p_id;
  if not found then return; end if;
  if need_member(m.group_id) <> 'admin' and m.user_id is distinct from auth.uid() then raise exception 'Admins only'; end if;
  delete from group_messages where group_messages.id = p_id;
end $$;

-- Co-admin: a role under the admin, who can run the group when the admin is away.
do $$ declare n text; begin
  for n in select conname from pg_constraint where conrelid = 'public.members'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%role%'
  loop execute format('alter table public.members drop constraint %I', n); end loop;
end $$;
alter table public.members add constraint members_role_check check (role in ('admin','co','member'));

create or replace function public.set_member_role(p_group uuid, p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  if p_role not in ('co','member') then raise exception 'Unknown role'; end if;
  update members set role = p_role where group_id = p_group and user_id = p_user and status = 'active' and role <> 'admin';
end $$;

create or replace function public.pending_members(p_group uuid) returns table (user_id uuid, name text) language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) not in ('admin','co') then raise exception 'Admins only'; end if;
  return query select m.user_id, p.name from members m join profiles p on p.id = m.user_id where m.group_id = p_group and m.status = 'pending' order by m.joined_at;
end $$;

-- Accept a request, or remove a member or request. A co-admin can remove ordinary members only.
create or replace function public.decide_member(p_group uuid, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare mine text := need_member(p_group); theirs text; begin
  if mine not in ('admin','co') then raise exception 'Admins only'; end if;
  if p_user = auth.uid() then raise exception 'Use Leave group for yourself'; end if;
  select role into theirs from members where group_id = p_group and user_id = p_user;
  if p_accept then update members set status = 'active' where group_id = p_group and user_id = p_user;
  else
    if theirs = 'admin' or (theirs = 'co' and mine <> 'admin') then raise exception 'Admins only'; end if;
    insert into group_removed (group_id, user_id) select group_id, user_id from members
      where group_id = p_group and user_id = p_user and status = 'active' on conflict do nothing;
    delete from members where group_id = p_group and user_id = p_user;
  end if;
end $$;

-- When the admin leaves, a co-admin takes over first.
create or replace function public.leave_group(p_group uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from members where group_id = p_group and user_id = auth.uid();
  if not found then raise exception 'You are not a member of this group'; end if;
  if not exists (select 1 from members where group_id = p_group and status = 'active') then delete from groups where id = p_group;
  elsif not exists (select 1 from members where group_id = p_group and role = 'admin') then
    update members set role = 'admin' where group_id = p_group and user_id =
      (select user_id from members where group_id = p_group and status = 'active' order by (role = 'co') desc, joined_at limit 1);
  end if;
end $$;

-- Joined, left and removed are told in the chat.
alter table public.group_messages add column if not exists event text;
update public.group_messages set event = 'level' where user_id is null and event is null;
create or replace function public.tell_member_change() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare g uuid; who uuid; kind text; n text; begin
  if tg_op = 'DELETE' then
    if old.status <> 'active' then return old; end if;
    g := old.group_id; who := old.user_id;
    kind := case when exists (select 1 from group_removed r where r.group_id = g and r.user_id = who) then 'removed' else 'left' end;
  else
    if new.status <> 'active' then return new; end if;
    if tg_op = 'UPDATE' then if old.status = 'active' then return new; end if; end if;
    if tg_op = 'INSERT' and new.role = 'admin' then return new; end if;
    g := new.group_id; who := new.user_id; kind := 'joined';
  end if;
  -- Nothing to tell when the whole group is being deleted.
  if exists (select 1 from groups where id = g) then
    n := coalesce((select clean_text(name) from profiles where id = who), 'একজন সদস্য');
    insert into group_messages (group_id, user_id, event, body) values (g, null, kind,
      case kind when 'joined' then n || ' দলে যোগ দিয়েছেন'
                when 'left' then n || ' দল থেকে বের হয়ে গেছেন'
                else n || '-কে দল থেকে সরানো হয়েছে' end);
  end if;
  return null;
end $$;
drop trigger if exists tell_member_change on public.members;
create trigger tell_member_change after insert or update or delete on public.members for each row execute function public.tell_member_change();

create or replace function public.tell_level_up() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := points_level(group_points(new.group_id)); begin
  update groups set told_level = n where id = new.group_id and coalesce(told_level, 1) < n;
  if found then
    insert into group_messages (group_id, user_id, event, body) values (new.group_id, null, 'level',
      '🎉 মাশাআল্লাহ! আমাদের দল লেভেল ' || n || '-এ পৌঁছেছে। (Reached level ' || n || ')'
      || case when n = 5 then ' এখন থেকে ৫০ জন পর্যন্ত সদস্য নেওয়া যাবে।' else '' end);
  end if;
  return new;
end $$;

-- One pinned message for each group.
alter table public.groups add column if not exists pinned_id bigint references public.group_messages(id) on delete set null;
create or replace function public.pin_message(p_group uuid, p_id bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) not in ('admin','co') then raise exception 'Admins only'; end if;
  if p_id is not null and not exists (select 1 from group_messages where id = p_id and group_id = p_group and event is null)
    then raise exception 'That message is not here'; end if;
  update groups set pinned_id = p_id where id = p_group;
end $$;
create or replace function public.pinned_message(p_group uuid) returns table (id bigint, name text, body text) language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_member(p_group);
  return query select m.id, clean_text(p.name), m.body from groups g join group_messages m on m.id = g.pinned_id join profiles p on p.id = m.user_id where g.id = p_group;
end $$;

create or replace function public.send_message(p_group uuid, p_body text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare body text := trim(coalesce(p_body, '')); begin
  perform need_member(p_group);
  if body = '' then return; end if;
  if char_length(body) > 500 then raise exception 'A message can be up to 500 letters'; end if;
  if (select count(*) from group_messages where user_id = auth.uid() and created_at > clock_timestamp() - interval '1 minute') >= 20
    then raise exception 'Too many messages. Wait a minute.'; end if;
  insert into group_messages (group_id, user_id, body) values (p_group, auth.uid(), clean_text(body));
  delete from group_messages m where m.group_id = p_group and m.created_at < now() - interval '90 days'
    and m.id is distinct from (select pinned_id from groups where id = p_group);
end $$;

-- Like group_chat, and also says which messages are events. group_chat stays for the older app.
create or replace function public.group_feed(p_group uuid)
returns table (id bigint, user_id uuid, name text, body text, sent_at timestamptz, is_me boolean, can_delete boolean, event text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare mine text := need_member(p_group); begin
  return query select * from (
    select g.id, g.user_id, case when g.user_id is null then 'DeenPartner' else clean_text(p.name) end, g.body, g.created_at,
      coalesce(g.user_id = auth.uid(), false),
      coalesce(g.user_id = auth.uid(), false) or mine = 'admin'
        or (mine = 'co' and not exists (select 1 from members a where a.group_id = p_group and a.user_id = g.user_id and a.role in ('admin','co'))),
      g.event
    from group_messages g left join profiles p on p.id = g.user_id
    where g.group_id = p_group and (g.user_id is null or g.user_id = auth.uid() or (select count(*) from message_reports r where r.message_id = g.id) < 3)
    order by g.id desc limit 100) x order by 1;
end $$;

create or replace function public.delete_message(p_id bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m group_messages; mine text; begin
  select * into m from group_messages where group_messages.id = p_id;
  if not found then return; end if;
  mine := need_member(m.group_id);
  if m.user_id is distinct from auth.uid() and mine <> 'admin' and not (mine = 'co' and not exists
    (select 1 from members a where a.group_id = m.group_id and a.user_id = m.user_id and a.role in ('admin','co')))
    then raise exception 'Admins only'; end if;
  delete from group_messages where group_messages.id = p_id;
end $$;
create or replace function public.report_message(p_id bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare g uuid; begin
  select group_id into g from group_messages where group_messages.id = p_id and user_id is not null;
  if not found then return; end if;
  perform need_member(g);
  insert into message_reports (message_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

-- An invitation from a co-admin needs no approval, like one from the admin.
create or replace function public.answer_invite(p_group uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare g groups; who uuid; boss boolean; begin
  select * into g from groups where id = p_group for update;
  select invited_by into who from group_invites where group_id = p_group and user_id = auth.uid();
  delete from group_invites where group_id = p_group and user_id = auth.uid();
  if not p_accept then return; end if;
  if who is null or not exists (select 1 from members where group_id = p_group and user_id = who and status = 'active')
    or exists (select 1 from group_removed where group_id = p_group and user_id = auth.uid()) then raise exception 'This invite is no longer valid'; end if;
  if (select count(*) from members where user_id = auth.uid()) >= 1 then raise exception 'You can be in only one group. Leave it first.'; end if;
  if (select count(*) from members where group_id = p_group) >= member_limit(p_group) then raise exception 'This group is full'; end if;
  boss := exists (select 1 from members where group_id = p_group and user_id = who and role in ('admin','co'));
  insert into members (group_id, user_id, status) values (p_group, auth.uid(), case when g.approval and not boss then 'pending' else 'active' end)
    on conflict do nothing;
end $$;

create or replace function public.delete_idle_guests() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare ids uuid[]; gids uuid[]; g uuid; begin
  select coalesce(array_agg(p.id), '{}') into ids from (
    select p.id from profiles p join auth.users u on u.id = p.id
    where u.is_anonymous and p.last_seen < now() - interval '90 days' limit 200) p;
  if cardinality(ids) = 0 then return 0; end if;
  select coalesce(array_agg(distinct group_id), '{}') into gids from members where user_id = any(ids);
  delete from auth.users where id = any(ids);
  foreach g in array gids loop
    if not exists (select 1 from members where group_id = g and status = 'active') then delete from groups where id = g;
    elsif not exists (select 1 from members where group_id = g and role = 'admin' and status = 'active') then
      update members set role = 'admin' where group_id = g and user_id =
        (select user_id from members where group_id = g and status = 'active' order by (role = 'co') desc, joined_at limit 1);
    end if;
  end loop;
  return cardinality(ids);
end $$;

revoke execute on function public.tell_member_change(), public.tell_level_up(), public.delete_idle_guests() from public, anon, authenticated;
revoke execute on function public.set_member_role(uuid, uuid, text), public.pin_message(uuid, bigint), public.pinned_message(uuid), public.group_feed(uuid),
  public.pending_members(uuid), public.decide_member(uuid, uuid, boolean), public.leave_group(uuid), public.send_message(uuid, text), public.report_message(bigint), public.delete_message(bigint), public.answer_invite(uuid, boolean) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, text), public.pin_message(uuid, bigint), public.pinned_message(uuid), public.group_feed(uuid),
  public.pending_members(uuid), public.decide_member(uuid, uuid, boolean), public.leave_group(uuid), public.send_message(uuid, text), public.report_message(bigint), public.delete_message(bigint), public.answer_invite(uuid, boolean) to authenticated;

-- A group's own badge: an icon and a colour that its admin picks. More of them open as the group levels up.
alter table public.groups add column if not exists badge_icon text;
alter table public.groups add column if not exists badge_color int;
alter table public.groups alter column badge_color drop not null;
alter table public.groups alter column badge_color drop default;
create or replace function public.badge_icon_level(p text) returns int language sql immutable as $$
  select case when p in ('mosque','crescent','leaf','tree','star','shield') then 1
    when p in ('book','lantern','mountain','river') then 5 when p in ('hills','sunrise','palm','forest') then 10
    when p in ('flame','geometric','flag') then 15 when p in ('crown','trophy','diamond') then 20 end
$$;
create or replace function public.badge_color_level(p int) returns int language sql immutable as $$
  select case when p in (0,1,6,7) then 1 when p in (2,3) then 5 when p in (4,5) then 10 when p = 8 then 15 when p = 9 then 20 end
$$;
-- A null icon or colour means the badge keeps its usual look there.
create or replace function public.set_group_badge(p_group uuid, p_icon text, p_color int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare lv int; begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  lv := points_level(group_points(p_group));
  if (p_icon is not null and badge_icon_level(p_icon) is null) or (p_color is not null and badge_color_level(p_color) is null)
    then raise exception 'Unknown badge'; end if;
  if coalesce(badge_icon_level(p_icon), 1) > lv or coalesce(badge_color_level(p_color), 1) > lv then raise exception 'This opens at a higher level'; end if;
  update groups set badge_icon = p_icon, badge_color = p_color where id = p_group;
end $$;
create or replace function public.group_badges(p_ids uuid[]) returns table (id uuid, icon text, color int)
language sql security definer set search_path = public, pg_temp as $$
  select g.id, g.badge_icon, g.badge_color from groups g where g.id = any(p_ids[1:50]) and (g.badge_icon is not null or g.badge_color is not null)
$$;
revoke execute on function public.set_group_badge(uuid, text, int), public.group_badges(uuid[]), public.badge_icon_level(text), public.badge_color_level(int) from public, anon;
grant execute on function public.set_group_badge(uuid, text, int), public.group_badges(uuid[]) to authenticated;

create or replace function public.tell_level_up() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := points_level(group_points(new.group_id)); was int; begin
  select coalesce(told_level, 1) into was from groups where id = new.group_id for update;
  if was < n then
    update groups set told_level = n where id = new.group_id;
    insert into group_messages (group_id, user_id, event, body) values (new.group_id, null, 'level',
      '🎉 মাশাআল্লাহ! আমাদের দল লেভেল ' || n || '-এ পৌঁছেছে। (Reached level ' || n || ')'
      || case when exists (select 1 from unnest(array[5,10,15,20]) u where u > was and u <= n) then ' 🔓 ব্যাজের নতুন আইকন আর রং খুলেছে।' else '' end
      || case when was < 5 and n >= 5 then ' এখন থেকে ৫০ জন পর্যন্ত সদস্য নেওয়া যাবে।' else '' end);
  end if;
  return new;
end $$;
revoke execute on function public.tell_level_up() from public, anon, authenticated;

-- Group khatm: members share the 30 paras between them. Only para numbers are kept.
create table if not exists public.khatms (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(), finished_at timestamptz);
create unique index if not exists khatms_one_open on public.khatms (group_id) where finished_at is null;
create table if not exists public.khatm_parts (
  khatm_id bigint not null references public.khatms(id) on delete cascade,
  para int not null check (para between 1 and 30),
  user_id uuid references public.profiles(id) on delete set null,
  done_at timestamptz, primary key (khatm_id, para));
-- How much of the para has been read.
alter table public.khatm_parts add column if not exists pct int not null default 0;
alter table public.khatms enable row level security;
alter table public.khatm_parts enable row level security;

create or replace function public.open_khatm(p_group uuid) returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint; begin
  select id into k from khatms where group_id = p_group and finished_at is null for update;
  if k is null then raise exception 'No khatm is running'; end if;
  return k;
end $$;
create or replace function public.start_khatm(p_group uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) not in ('admin','co') then raise exception 'Admins only'; end if;
  insert into khatms (group_id) values (p_group) on conflict do nothing;
  if found then
    insert into group_messages (group_id, user_id, event, body) values (p_group, null, 'khatm', '📖 নতুন গ্রুপ খতম শুরু হয়েছে। প্ল্যান ট্যাব থেকে নিজের পারা বেছে নিন।');
  end if;
end $$;
create or replace function public.cancel_khatm(p_group uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if need_member(p_group) <> 'admin' then raise exception 'Admins only'; end if;
  delete from khatms where group_id = p_group and finished_at is null;
end $$;
create or replace function public.take_para(p_group uuid, p_para int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint; begin
  perform need_member(p_group);
  k := open_khatm(p_group);
  if p_para is null or p_para not between 1 and 30 then raise exception 'No such para'; end if;
  if (select count(*) from khatm_parts where khatm_id = k and user_id = auth.uid() and done_at is null) >= 5
    then raise exception 'Finish one of your paras first'; end if;
  insert into khatm_parts (khatm_id, para, user_id) values (k, p_para, auth.uid()) on conflict do nothing;
  if not found then raise exception 'Someone already took that para'; end if;
end $$;
-- Gives back an unread para: your own, or anyone's if you run the group.
create or replace function public.drop_para(p_group uuid, p_para int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r text; k bigint; begin
  r := need_member(p_group);
  k := open_khatm(p_group);
  delete from khatm_parts where khatm_id = k and para = p_para and done_at is null and (user_id = auth.uid() or r in ('admin','co'));
end $$;
drop function if exists public.set_para(uuid, int, int);
create or replace function public.set_para(p_group uuid, p_para int, p_pct int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint; n int; begin
  perform need_member(p_group);
  k := open_khatm(p_group);
  if p_pct is null or p_pct not between 0 and 100 then raise exception 'Give a percentage from 0 to 100'; end if;
  update khatm_parts set pct = p_pct, done_at = case when p_pct = 100 then clock_timestamp() end where khatm_id = k and para = p_para and user_id = auth.uid();
  if not found then raise exception 'That para is not yours'; end if;
  if (select count(*) from khatm_parts where khatm_id = k and done_at is not null) = 30 then
    update khatms set finished_at = clock_timestamp() where id = k;
    select count(*) into n from khatms where group_id = p_group and finished_at is not null;
    insert into group_messages (group_id, user_id, event, body) values (p_group, null, 'khatm', '🎉 আলহামদুলিল্লাহ! আমাদের দলের ' || n || ' নম্বর খতম সম্পন্ন হয়েছে।');
  end if;
end $$;
create or replace function public.khatm_state(p_group uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint; begin
  perform need_member(p_group);
  select id into k from khatms where group_id = p_group and finished_at is null;
  return jsonb_build_object('active', k is not null,
    'finished', (select count(*) from khatms where group_id = p_group and finished_at is not null),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('para', x.para, 'name', coalesce(clean_text(p.name), '—'), 'mine', coalesce(x.user_id = auth.uid(), false), 'done', x.done_at is not null, 'pct', case when x.done_at is not null then 100 else x.pct end) order by x.para)
      from khatm_parts x left join profiles p on p.id = x.user_id where x.khatm_id = k), '[]'::jsonb));
end $$;
-- Someone who leaves gives their unread paras back.
create or replace function public.free_khatm_parts() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from khatm_parts x using khatms k where k.id = x.khatm_id and k.group_id = old.group_id and k.finished_at is null and x.user_id = old.user_id and x.done_at is null;
  return old;
end $$;
drop trigger if exists free_khatm_parts on public.members;
create trigger free_khatm_parts after delete on public.members for each row execute function public.free_khatm_parts();

-- Group polls. Members see the totals, never who chose what.
create table if not exists public.group_polls (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  question text not null, options text[] not null,
  created_at timestamptz not null default clock_timestamp(), closed_at timestamptz);
create table if not exists public.poll_votes (
  poll_id bigint not null references public.group_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice int not null, primary key (poll_id, user_id));
alter table public.group_polls enable row level security;
alter table public.poll_votes enable row level security;

create or replace function public.create_poll(p_group uuid, p_question text, p_options text[]) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare q text := trim(coalesce(p_question, '')); o text[]; begin
  if need_member(p_group) not in ('admin','co') then raise exception 'Admins only'; end if;
  select array_agg(clean_text(trim(x.t)) order by x.i) into o from unnest(p_options) with ordinality x(t, i) where trim(coalesce(x.t, '')) <> '';
  if char_length(q) < 3 or char_length(q) > 150 then raise exception 'Write a question'; end if;
  if coalesce(array_length(o, 1), 0) not between 2 and 4 then raise exception 'Give 2 to 4 choices'; end if;
  if exists (select 1 from unnest(o) c where char_length(c) > 60) then raise exception 'A choice is too long'; end if;
  perform 1 from groups where id = p_group for update;
  if (select count(*) from group_polls where group_id = p_group and closed_at is null) >= 3 then raise exception 'Close a poll first'; end if;
  insert into group_polls (group_id, question, options) values (p_group, clean_text(q), o);
  delete from group_polls where group_id = p_group and closed_at is not null and id not in (select id from group_polls where group_id = p_group order by id desc limit 20);
  insert into group_messages (group_id, user_id, event, body) values (p_group, null, 'poll', '📊 নতুন পোল: ' || clean_text(q));
end $$;
create or replace function public.vote_poll(p_id bigint, p_choice int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v group_polls; begin
  select * into v from group_polls where id = p_id;
  if v.id is null then raise exception 'That poll is gone'; end if;
  perform need_member(v.group_id);
  if v.closed_at is not null then raise exception 'This poll is closed'; end if;
  if p_choice is null or p_choice not between 1 and array_length(v.options, 1) then raise exception 'No such choice'; end if;
  insert into poll_votes (poll_id, user_id, choice) values (p_id, auth.uid(), p_choice) on conflict (poll_id, user_id) do update set choice = excluded.choice;
end $$;
-- Closes a poll, or removes it.
create or replace function public.end_poll(p_id bigint, p_remove boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare g uuid; begin
  select group_id into g from group_polls where id = p_id;
  if g is null then return; end if;
  if need_member(g) not in ('admin','co') then raise exception 'Admins only'; end if;
  if p_remove then delete from group_polls where id = p_id;
  else update group_polls set closed_at = coalesce(closed_at, clock_timestamp()) where id = p_id; end if;
end $$;
create or replace function public.poll_list(p_group uuid) returns table (id bigint, question text, options text[], votes int[], mine int, open boolean) language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_member(p_group);
  return query select q.id, q.question, q.options,
    (select array_agg((select count(*)::int from poll_votes v join members m on m.user_id = v.user_id and m.group_id = q.group_id and m.status = 'active' where v.poll_id = q.id and v.choice = i) order by i)
       from generate_series(1, array_length(q.options, 1)) i),
    (select v.choice from poll_votes v where v.poll_id = q.id and v.user_id = auth.uid()),
    q.closed_at is null
  from group_polls q where q.group_id = p_group order by (q.closed_at is null) desc, q.id desc limit 6;
end $$;

revoke execute on function public.open_khatm(uuid), public.free_khatm_parts() from public, anon, authenticated;
revoke execute on function public.start_khatm(uuid), public.cancel_khatm(uuid), public.take_para(uuid, int), public.drop_para(uuid, int), public.set_para(uuid, int, int), public.khatm_state(uuid),
  public.create_poll(uuid, text, text[]), public.vote_poll(bigint, int), public.end_poll(bigint, boolean), public.poll_list(uuid) from public, anon;
grant execute on function public.start_khatm(uuid), public.cancel_khatm(uuid), public.take_para(uuid, int), public.drop_para(uuid, int), public.set_para(uuid, int, int), public.khatm_state(uuid),
  public.create_poll(uuid, text, text[]), public.vote_poll(bigint, int), public.end_poll(bigint, boolean), public.poll_list(uuid) to authenticated;

-- "Overall" in the leaderboard: p_category 'all'. One point for each dhikr, 100 for a Quran page or 10 for an ayah.
-- Every category counts, also in a group that competes in only some of them. Anyone hiding a number has their total hidden too.
create or replace function public.has_overall() returns boolean language sql immutable set search_path = public, pg_temp as $$ select true $$;
revoke execute on function public.has_overall() from public, anon;
grant execute on function public.has_overall() to authenticated;

create or replace function public.group_board(p_group uuid, p_category text, p_from date)
returns table (user_id uuid, name text, total bigint, is_me boolean, role text, place bigint, hidden boolean, group_total bigint)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform need_member(p_group);
  return query
  with s as (
    select m.user_id as uid, p.name as nm, m.role as rl, (case when p_category = 'all' then cardinality(p.hidden) > 0 else p_category = any(p.hidden) end) as hid, (case when p_category = 'all' then coalesce(sum(a.count) filter (where a.category not in ('quran','ayahs')), 0)
        + coalesce(sum(a.count) filter (where a.category = 'quran'), 0) * 100 + coalesce(sum(a.count) filter (where a.category = 'ayahs'), 0) * 10
      else coalesce(sum(a.count), 0) end)::bigint as tot
    from members m join profiles p on p.id = m.user_id
    left join activity a on a.user_id = m.user_id and (a.category = p_category or (p_category = 'all' and a.category in ('istighfar','durood','zikr','quran','ayahs'))) and a.day >= greatest(p_from, current_date - 31, m.joined_at::date)
    where m.group_id = p_group and m.status = 'active' group by m.user_id, p.name, m.role, p.hidden)
  select s.uid, s.nm, case when s.hid and s.uid <> auth.uid() then null else s.tot end, s.uid = auth.uid(), s.rl,
    rank() over (order by s.tot desc), s.hid, (sum(s.tot) over ())::bigint
  from s order by s.tot desc, s.nm;
end $$;

create or replace function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint, country text, hidden boolean)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, f.name, p.district, p.country, (case when p_category = 'all' then cardinality(f.hidden) > 0 else p_category = any(f.hidden) end) as hid,
      (case when p_category = 'all' then coalesce(sum(a.count) filter (where a.category not in ('quran','ayahs')), 0)
        + coalesce(sum(a.count) filter (where a.category = 'quran'), 0) * 100 + coalesce(sum(a.count) filter (where a.category = 'ayahs'), 0) * 10
      else coalesce(sum(a.count), 0) end)::bigint as total
    from public_players p join profiles f on f.id = p.user_id
    left join activity a on a.user_id = p.user_id and (a.category = p_category or (p_category = 'all' and a.category in ('istighfar','durood','zikr','quran','ayahs'))) and a.day >= greatest(p_from, current_date - 31, p.joined)
    where (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))
      and (p.user_id = auth.uid() or (select count(*) from reports r where r.target = p.user_id) < 5)
    group by p.user_id, f.name, p.district, p.country, f.hidden),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s)
  select r.user_id, r.name, r.district, case when r.hid and r.user_id <> auth.uid() then null else r.total end,
    r.user_id = auth.uid(), r.place, r.country, r.hid from ranked r
  where r.place <= 50 or r.user_id = auth.uid() order by r.place, r.name limit 60
$$;

create or replace function public.friend_board(p_category text, p_from date)
returns table (user_id uuid, name text, total bigint, is_me boolean, place bigint, hidden boolean)
language sql security definer set search_path = public, pg_temp as $$
  with people as (
    select auth.uid() as uid
    union select case when f.requester = auth.uid() then f.addressee else f.requester end from friendships f
      where f.accepted and auth.uid() in (f.requester, f.addressee)),
  s as (
    select p.id as uid, p.name as nm, (case when p_category = 'all' then cardinality(p.hidden) > 0 else p_category = any(p.hidden) end) as hid, (case when p_category = 'all' then coalesce(sum(a.count) filter (where a.category not in ('quran','ayahs')), 0)
        + coalesce(sum(a.count) filter (where a.category = 'quran'), 0) * 100 + coalesce(sum(a.count) filter (where a.category = 'ayahs'), 0) * 10
      else coalesce(sum(a.count), 0) end)::bigint as tot
    from people x join profiles p on p.id = x.uid
    left join activity a on a.user_id = p.id and (a.category = p_category or (p_category = 'all' and a.category in ('istighfar','durood','zikr','quran','ayahs'))) and a.day >= greatest(p_from, current_date - 31)
    group by p.id, p.name, p.hidden),
  ranked as (select s.*, rank() over (order by s.tot desc) as pl from s)
  select r.uid, r.nm, case when r.hid and r.uid <> auth.uid() then null else r.tot end, r.uid = auth.uid(), r.pl, r.hid
  from ranked r order by r.pl, r.nm
$$;

create or replace function public.group_ranks(p_type text, p_scope text, p_category text, p_from date)
returns table (id uuid, name text, total bigint, members bigint, is_mine boolean, district text, country text, place bigint, type text, level int)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  listed as (
    select g.id, g.name, g.type, p.district, p.country, g.categories from groups g
    left join lateral (select pp.district, pp.country from members m join public_players pp on pp.user_id = m.user_id
      where m.group_id = g.id and m.role = 'admin' and m.status = 'active' order by m.joined_at limit 1) p on true
    where (p_type = '' or g.type = p_type) and (p_category = 'all' or p_category = any(g.categories))
      and (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))),
  scores as (
    select l.id, l.name, l.type, l.district, l.country,
      coalesce((select sum(x.pts) from (select (case when p_category = 'all' then coalesce(sum(h.count) filter (where h.category not in ('quran','ayahs')), 0)
        + coalesce(sum(h.count) filter (where h.category = 'quran'), 0) * 100 + coalesce(sum(h.count) filter (where h.category = 'ayahs'), 0) * 10
      else coalesce(sum(h.count), 0) end)::bigint as pts
        from group_history h where h.group_id = l.id and (h.category = p_category or (p_category = 'all' and h.category in ('istighfar','durood','zikr','quran','ayahs'))) and h.day >= greatest(p_from, current_date - 31)
        group by h.user_id) x), 0)::bigint as total,
      count(distinct m.user_id) as members, bool_or((case when p_category = 'all' then cardinality(f.hidden) > 0 else p_category = any(f.hidden) end)) as hid,
      exists (select 1 from members x where x.group_id = l.id and x.user_id = auth.uid() and x.status = 'active') as mine
    from listed l join members m on m.group_id = l.id and m.status = 'active' join profiles f on f.id = m.user_id
    group by l.id, l.name, l.type, l.district, l.country, l.categories),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s),
  top as (select * from ranked order by place, name limit 50)
  -- A group of one would give away that person's hidden number.
  select r.id, r.name, case when r.members = 1 and r.hid and not r.mine then null else r.total end, r.members, r.mine, r.district, r.country, r.place,
    r.type, points_level(group_points(r.id))
  from top r order by r.place, r.name
$$;

-- A second name for the public ranking (changed once a month) and a profile photo for friends and group members.
alter table public.profiles add column if not exists alias text;
alter table public.profiles add column if not exists alias_month date;
alter table public.profiles add column if not exists photo text;

create or replace function public.knows(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_user = auth.uid()
    or exists (select 1 from friendships f where f.accepted and ((f.requester = auth.uid() and f.addressee = p_user) or (f.requester = p_user and f.addressee = auth.uid())))
    or exists (select 1 from members a join members b on b.group_id = a.group_id
      where a.user_id = auth.uid() and a.status = 'active' and b.user_id = p_user and b.status = 'active')
$$;

create or replace function public.set_alias(p_alias text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare n text := nullif(trim(regexp_replace(coalesce(p_alias, ''), '\s+', ' ', 'g')), '');
  this_month date := date_trunc('month', now() at time zone 'Asia/Dhaka')::date;
  old record;
begin
  select alias, alias_month into old from profiles where id = auth.uid() for update;
  if not found then raise exception 'Enter your name first'; end if;
  if n is not distinct from old.alias then return; end if;
  if old.alias_month = this_month then raise exception 'ALIAS_MONTH'; end if;
  if n is not null and (char_length(n) not between 2 and 24 or clean_text(n) <> n or position('deenpartner' in lower(n)) > 0) then raise exception 'ALIAS_BAD'; end if;
  update profiles set alias = n, alias_month = this_month where id = auth.uid();
end $$;

create or replace function public.set_photo(p_photo text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_photo is not null and (p_photo not like 'data:image/jpeg;base64,%' or char_length(p_photo) > 40000) then raise exception 'That picture is too large'; end if;
  update profiles set photo = p_photo where id = auth.uid();
end $$;

create or replace function public.my_profile() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('alias', alias, 'photo', photo,
    'can_change', coalesce(alias_month < date_trunc('month', now() at time zone 'Asia/Dhaka')::date, true))
  from profiles where id = auth.uid()
$$;

create or replace function public.photos(p_ids uuid[]) returns table (user_id uuid, photo text) language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.photo from profiles p where p.id = any(p_ids[1:100]) and p.photo is not null and knows(p.id)
$$;

create or replace function public.public_board(p_scope text, p_category text, p_from date)
returns table (user_id uuid, name text, district text, total bigint, is_me boolean, place bigint, country text, hidden boolean)
language sql security definer set search_path = public, pg_temp as $$
  with me as (select * from public_players x where x.user_id = auth.uid()),
  scores as (
    select p.user_id, coalesce(f.alias, f.name) as name, p.district, p.country, (case when p_category = 'all' then cardinality(f.hidden) > 0 else p_category = any(f.hidden) end) as hid,
      (case when p_category = 'all' then coalesce(sum(a.count) filter (where a.category not in ('quran','ayahs')), 0)
        + coalesce(sum(a.count) filter (where a.category = 'quran'), 0) * 100 + coalesce(sum(a.count) filter (where a.category = 'ayahs'), 0) * 10
      else coalesce(sum(a.count), 0) end)::bigint as total
    from public_players p join profiles f on f.id = p.user_id
    left join activity a on a.user_id = p.user_id and (a.category = p_category or (p_category = 'all' and a.category in ('istighfar','durood','zikr','quran','ayahs'))) and a.day >= greatest(p_from, current_date - 31, p.joined)
    where (p_scope = 'world'
        or (p_scope = 'country' and p.country = (select country from me))
        or (p_scope = 'district' and p.country = (select country from me) and p.district = (select district from me)))
      and (p.user_id = auth.uid() or (select count(*) from reports r where r.target = p.user_id) < 5)
    group by p.user_id, f.alias, f.name, p.district, p.country, f.hidden),
  ranked as (select s.*, rank() over (order by s.total desc) as place from scores s)
  select r.user_id, r.name, r.district, case when r.hid and r.user_id <> auth.uid() then null else r.total end,
    r.user_id = auth.uid(), r.place, r.country, r.hid from ranked r
  where r.place <= 50 or r.user_id = auth.uid() order by r.place, r.name limit 60
$$;

create or replace function public.person_record(p_user uuid, p_month date)
returns table (name text, category text, this_month bigint, best bigint, best_month date, total bigint, shown boolean)
language sql security definer set search_path = public, pg_temp as $$
  with who as (select f.id, case when knows(f.id) then f.name else coalesce(f.alias, f.name) end as name, f.hidden, f.show_record, coalesce(p.joined, current_date) as joined from profiles f
    left join public_players p on p.user_id = f.id
    where f.id = p_user and exists (select 1 from profiles where profiles.id = auth.uid())),
  capped as (
    select a.category, a.day, a.count as n
    from activity a where a.user_id = p_user),
  monthly as (
    select c.category, date_trunc('month', c.day)::date as month, sum(c.n)::bigint as total
    from capped c, who w where c.day >= w.joined or w.id = auth.uid() group by 1, 2),
  cats as (select c.category, c.ord from unnest(array['istighfar','durood','zikr','quran','ayahs']) with ordinality as c(category, ord))
  select w.name, c.category,
    case when w.id <> auth.uid() and c.category = any(w.hidden) then null else coalesce((select m.total from monthly m where m.category = c.category and m.month = case when w.id = auth.uid() then date_trunc('month', p_month)::date else date_trunc('month', now() at time zone 'Asia/Dhaka')::date end), 0) end,
    case when w.id <> auth.uid() and (c.category = any(w.hidden) or not w.show_record) then null else coalesce((select max(m.total) from monthly m where m.category = c.category), 0) end,
    case when w.id <> auth.uid() and (c.category = any(w.hidden) or not w.show_record) then null else (select m.month from monthly m where m.category = c.category and m.total > 0 order by m.total desc, m.month desc limit 1) end,
    case when w.id = auth.uid() then coalesce((select sum(x.n) from capped x where x.category = c.category), 0)::bigint end,
    w.show_record
  from who w, cats c order by c.ord
$$;

create or replace function public.my_friends() returns table (user_id uuid, name text, state text) language sql security definer set search_path = public, pg_temp as $$
  select p.id, case when not f.accepted and f.requester = auth.uid() then coalesce(p.alias, p.name) else p.name end, case when f.accepted then 'friend' when f.requester = auth.uid() then 'sent' else 'received' end
  from friendships f join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee) order by f.created_at
$$;

create or replace function public.request_friend(p_user uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare n text; begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Enter your name first'; end if;
  if p_user = auth.uid() then raise exception 'That is your own code'; end if;
  select coalesce(alias, name) into n from profiles where id = p_user;
  if n is null then raise exception 'No one found'; end if;
  update friendships set accepted = true where requester = p_user and addressee = auth.uid();
  if found then return n; end if;
  if (select count(*) from friendships where requester = auth.uid() and not accepted) >= 100 then raise exception 'Too many requests are waiting'; end if;
  insert into friendships (requester, addressee) values (auth.uid(), p_user) on conflict do nothing;
  return n;
end $$;

create or replace function public.my_account() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare due boolean; begin
  if auth.uid() is null then return null; end if;
  update profiles set last_seen = now() where id = auth.uid();
  insert into housekeeping (cleaned) values (current_date)
    on conflict (id) do update set cleaned = excluded.cleaned where housekeeping.cleaned < excluded.cleaned
    returning true into due;
  if due then
    -- A failed clean-up must never stop someone from signing in.
    begin perform delete_idle_guests(); exception when others then raise warning 'guest clean-up: %', sqlerrm; end;
  end if;
  return (select jsonb_build_object('name', p.name, 'hidden', p.hidden, 'alias', p.alias, 'photo', p.photo,
      'country', (select country from public_players where user_id = p.id),
      'district', (select district from public_players where user_id = p.id),
      'activity', coalesce((select jsonb_agg(jsonb_build_object('day', a.day, 'category', a.category, 'count', a.count))
        from activity a where a.user_id = p.id and a.count > 0 and a.day > current_date - 400), '[]'::jsonb))
    from profiles p where p.id = auth.uid());
end $$;

revoke execute on function public.knows(uuid) from public, anon, authenticated;
revoke execute on function public.set_alias(text), public.set_photo(text), public.my_profile(), public.photos(uuid[]) from public, anon;
grant execute on function public.set_alias(text), public.set_photo(text), public.my_profile(), public.photos(uuid[]) to authenticated;

-- Monthly Hifz lobbies: one para or surah per person each month. Safe to run again; deletes nothing.
create table if not exists public.hifz_entries (
  user_id uuid not null references public.profiles(id) on delete cascade, month date not null,
  kind text not null check (kind in ('p','s')), num int not null, done int not null default 0,
  updated timestamptz not null default now(), finished_at timestamptz,
  primary key (user_id, month));
alter table public.hifz_entries enable row level security;

create or replace function public.hifz_month() returns date language sql stable set search_path = public, pg_temp as $$
  select date_trunc('month', now() at time zone 'Asia/Dhaka')::date
$$;

-- Pages in a para (15-line print) or ayahs in a surah; null when there is no such one.
create or replace function public.hifz_total(p_kind text, p_num int) returns int language sql immutable set search_path = public, pg_temp as $$
  select case p_kind
    when 'p' then (array[21,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,20,24,25])[p_num]
    when 's' then (array[7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6])[p_num]
  end
$$;

create or replace function public.hifz_mine() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('kind', kind, 'num', num, 'done', done) from hifz_entries where user_id = auth.uid() and month = hifz_month()
$$;

create or replace function public.hifz_counts() returns table (kind text, num int, members bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select e.kind, e.num, count(*) from hifz_entries e where e.month = hifz_month() group by 1, 2
$$;

create or replace function public.hifz_join(p_kind text, p_num int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Enter your name first'; end if;
  if hifz_total(p_kind, p_num) is null then raise exception 'No such lobby'; end if;
  insert into hifz_entries (user_id, month, kind, num) values (auth.uid(), hifz_month(), p_kind, p_num) on conflict do nothing;
  if not found then raise exception 'HIFZ_ONE'; end if;
end $$;

create or replace function public.hifz_leave() returns void language sql security definer set search_path = public, pg_temp as $$
  delete from hifz_entries where user_id = auth.uid() and month = hifz_month()
$$;

create or replace function public.hifz_progress(p_done int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update hifz_entries set done = greatest(0, least(coalesce(p_done, 0), hifz_total(kind, num))), updated = now(),
    finished_at = case when p_done >= hifz_total(kind, num) then coalesce(finished_at, now()) end
    where user_id = auth.uid() and month = hifz_month();
  if not found then raise exception 'Join a lobby first'; end if;
end $$;

-- Everyone in one lobby, by the ranking name: finished first (earliest first), then by how much is done.
create or replace function public.hifz_lobby(p_kind text, p_num int)
returns table (user_id uuid, name text, done int, finished boolean, is_me boolean, place bigint) language sql stable security definer set search_path = public, pg_temp as $$
  with ranked as (
    select e.user_id, coalesce(p.alias, p.name) as name, e.done, e.finished_at is not null as finished,
      rank() over (order by e.finished_at asc nulls last, e.done desc) as place
    from hifz_entries e join profiles p on p.id = e.user_id
    where e.month = hifz_month() and e.kind = p_kind and e.num = p_num
      and exists (select 1 from profiles where id = auth.uid())
      and (e.user_id = auth.uid() or (select count(*) from reports r where r.target = e.user_id) < 5))
  select r.user_id, r.name, r.done, r.finished, r.user_id = auth.uid(), r.place from ranked r
  where r.place <= 100 or r.user_id = auth.uid() order by r.place, r.name limit 120
$$;

revoke execute on function public.hifz_month(), public.hifz_total(text, int) from public, anon, authenticated;
revoke execute on function public.hifz_mine(), public.hifz_counts(), public.hifz_join(text, int), public.hifz_leave(), public.hifz_progress(int), public.hifz_lobby(text, int) from public, anon;
grant execute on function public.hifz_mine(), public.hifz_counts(), public.hifz_join(text, int), public.hifz_leave(), public.hifz_progress(int), public.hifz_lobby(text, int) to authenticated;
select 'HIFZ LOBBY DONE';
