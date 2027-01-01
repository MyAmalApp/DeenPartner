import { ReactNode, useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { badges } from '../friday';
import { Image, Share, TextInput, View } from 'react-native';
import { deleteAccount, hasSession, rpc, signIn } from '../api';
import { pickPhoto } from '../photos';
import { CATS } from '../compete';
import { flag, PlaceFields } from './Welcome';
import AccountCard from './AccountCard';
import { Credits } from './Mushaf';
import { DEEDS } from '../data';
import { dayKey, initial, offset, streak, toggle, total, useApp } from '../store';
import { Card, Check, Chip, Icon, IconName, T, Tap } from '../ui';
import { useField } from './Worship';

export function Deeds() {
  const { c, t, data, day, updateDay } = useApp();
  const field = useField();
  const [own, setOwn] = useState('');
  const custom = day.deeds.filter(x => x.startsWith('own:'));
  const add = () => { if (own.trim()) updateDay(d => ({ ...d, deeds: [...new Set([...d.deeds, `own:${own.trim()}`])] })); setOwn(''); };
  return (
    <View style={{ gap: 14 }}>
      <T size={26} w="black">{t('deeds')}</T>
      <T color={c.muted}>{t('private')}</T>
      <Card><View>
        {DEEDS.map(([id, en, bn], i) => <Check key={id} label={data.lang === 'en' ? en : bn} on={day.deeds.includes(id)} last={i === DEEDS.length - 1 && !custom.length} onPress={() => updateDay(d => ({ ...d, deeds: toggle(d.deeds, id) }))} />)}
        {custom.map((id, i) => <Check key={id} label={id.slice(4)} on last={i === custom.length - 1} onPress={() => updateDay(d => ({ ...d, deeds: toggle(d.deeds, id) }))} />)}
      </View></Card>
      <Card><View style={{ flexDirection: 'row', gap: 8 }}><TextInput {...field} value={own} onChangeText={setOwn} placeholder={t('own')} onSubmitEditing={add} /><Chip label={t('add')} onPress={add} /></View></Card>
    </View>
  );
}

// One line of the menu: an icon, a name, what is set now, and either something to open or something to do.
function Row({ icon, label, value, open, onPress, warn, last, children }: { icon: IconName; label: string; value?: string; open?: boolean; onPress: () => void; warn?: boolean; last?: boolean; children?: ReactNode }) {
  const { c } = useApp();
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <Tap label={label} accessibilityState={open === undefined ? {} : { expanded: open }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62 }}>
        <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: warn ? c.goldSoft : c.soft }}><Icon name={icon} size={20} color={warn ? c.goldText : c.green} /></View>
        <T size={15} w="bold" color={warn ? c.goldText : c.text} style={{ flex: 1 }}>{label}</T>
        {!!value && <T size={12} color={c.muted} numberOfLines={1} style={{ maxWidth: '40%' }}>{value}</T>}
        {open !== undefined && <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.muted} />}
      </Tap>
      {open && !!children && <View style={{ gap: 12, paddingBottom: 14 }}>{children}</View>}
    </View>
  );
}

export function Profile() {
  const { c, t, data, update, refreshMe, me, onBack } = useApp();
  const field = useField();
  const [moving, setMoving] = useState(data.place ?? { country: 'BD', district: '' });
  const [opened, setOpened] = useState('');
  const [naming, setNaming] = useState<string | null>(null);
  const hidden = data.hidden ?? [];
  const [armed, setArmed] = useState(false);
  const [failed, setFailed] = useState(false);
  const week = [-6, -5, -4, -3, -2, -1, 0].map(n => ({ d: offset(n), v: total(data.days[dayKey(offset(n))]) }));
  const max = Math.max(1, ...week.map(w => w.v));
  const all = Object.values(data.days).reduce((a, d) => a + total(d), 0);
  const show = (id: string) => ({ open: opened === id, onPress: () => setOpened(opened === id ? '' : id) });
  const saveName = () => {
    const name = (naming ?? '').trim();
    if (!name) return;
    update(d => ({ ...d, name }));
    setNaming(null);
  };
  const [settings, setSettings] = useState(false);
  // Back leaves Settings first.
  useEffect(() => {
    if (!settings) return;
    onBack.current = () => { setSettings(false); return true; };
    return () => { onBack.current = null; };
  }, [settings, onBack]);
  const [online, setOnline] = useState<{ alias: string | null; photo: string | null; can_change: boolean } | null>(null);
  const [alias, setAlias] = useState('');
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState('');
  const explain = (e: Error) => setProblem(t(/ALIAS_BAD/.test(e.message) ? 'rankNameBad' : /ALIAS_MONTH/.test(e.message) ? 'rankNameLocked' : /set_alias|set_photo|my_profile|schema cache/.test(e.message) ? 'newNeedSql' : 'noNet'));
  const loadProfile = async () => {
    if (!(await hasSession())) return;
    const p = await rpc<{ alias: string | null; photo: string | null; can_change: boolean } | null>('my_profile');
    if (!p) return;
    setOnline(p); setAlias(p.alias ?? '');
    // A picture chosen before the account existed, or on a new phone.
    if (data.photo && !p.photo) await rpc('set_photo', { p_photo: data.photo });
    else if (p.photo && !data.photo) update(d => ({ ...d, photo: p.photo! }));
  };
  useEffect(() => { loadProfile().catch(() => {}); }, []);
  const setPhoto = async (photo: string | undefined) => {
    setProblem('');
    update(d => ({ ...d, photo }));
    if (!data.name.trim()) return;
    try { await signIn(data.name.trim()); await rpc('set_photo', { p_photo: photo ?? null }); } catch (e) { explain(e as Error); }
  };
  const choosePhoto = async () => {
    try { const photo = await pickPhoto(); if (photo) await setPhoto(photo); } catch { setProblem(t('photoFailed')); }
  };
  const saveAlias = async () => {
    if (!data.name.trim()) return setProblem(t('needName'));
    if (!sure) return setSure(true);
    setSure(false); setProblem('');
    try { await signIn(data.name.trim()); await rpc('set_alias', { p_alias: alias }); await loadProfile(); } catch (e) { explain(e as Error); }
  };
  const problemLine = !!problem && <T w="bold" color={c.goldText}>{problem}</T>;
  if (settings) return (
    <View style={{ gap: 14 }}>
      <T size={26} w="black">{t('settingsWord')}</T>
      {problemLine}
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <Row icon="incognito" label={t('rankName')} value={online?.alias ?? t('rankNameSame')} {...show('alias')}>
          <T size={12} color={c.muted}>{t('rankNameHow')}</T>
          {online && !online.can_change ? <T size={12} w="bold" color={c.goldText}>{t('rankNameLocked')}</T> : (
            <>
              <TextInput {...field} accessibilityLabel={t('rankName')} value={alias} onChangeText={v => { setAlias(v); setSure(false); setProblem(''); }} placeholder={t('rankName')} maxLength={24} />
              {sure && <T size={12} color={c.goldText}>{t('rankNameSure')}</T>}
              <Chip label={t(sure ? 'rankNameYes' : 'saveName')} on onPress={saveAlias} />
            </>
          )}
        </Row>
        <Row icon="eye-off-outline" label={t('privacyTitle')} value={hidden.length ? `${hidden.length} ${t('hiddenCount')}` : t('nothingHidden')} {...show('hide')}>
          <T size={12} color={c.muted}>{t('privacyNote')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CATS.map(x => <Chip key={x} on={hidden.includes(x)} label={`${hidden.includes(x) ? '🔒 ' : ''}${t(x)}`} onPress={() => update(d => ({ ...d, hidden: hidden.includes(x) ? hidden.filter(y => y !== x) : [...hidden, x] }))} />)}
          </View>
        </Row>
        <Row icon="map-marker-outline" label={t('placeTitle')} value={data.place?.district} {...show('place')}>
          <PlaceFields country={moving.country} district={moving.district} onChange={(country, district) => {
            setMoving({ country, district });
            if (district.trim().length >= 2) update(d => ({ ...d, place: { country, district: district.trim() } }));
          }} />
        </Row>
        {!!data.photo && <Row icon="image-remove" label={t('removePhoto')} onPress={() => setPhoto(undefined)} />}
        <Row icon="translate" label={t('appLang')} value={data.lang === 'en' ? 'English' : 'বাংলা'} onPress={() => update(d => ({ ...d, lang: d.lang === 'en' ? 'bn' : 'en' }))} />
        <Row icon={data.dark ? 'weather-night' : 'white-balance-sunny'} label={t('darkMode')} value={data.dark ? '✓' : ''} onPress={() => update(d => ({ ...d, dark: !d.dark }))} />
        <Row icon="export-variant" label={t('export')} onPress={() => { Share.share({ message: JSON.stringify(data) }).catch(() => {}); }} />
        <Row icon="delete-outline" warn last label={t(armed ? 'confirm' : 'erase')} onPress={() => {
          if (!armed) return setArmed(true);
          setArmed(false);
          // Erase the phone only after the online account is gone, so a failed request can be retried.
          deleteAccount().then(() => { update(d => ({ ...initial(), lang: d.lang, dark: d.dark })); refreshMe(); }, () => setFailed(true));
        }} />
      </Card>
      {me.google && <AccountCard />}
      <Credits />
      {failed && <T color={c.goldText}>{t('noNet')}</T>}
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      <LinearGradient colors={c.hero} style={{ borderRadius: 26, padding: 18, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Tap label={t(data.photo ? 'changePhoto' : 'addPhoto')} onPress={choosePhoto} style={{ width: 68, height: 68 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#E9CD85', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              {data.photo ? <Image source={{ uri: data.photo }} style={{ width: 64, height: 64 }} /> : <T size={28} w="black" color="#0A2E23">{data.name.trim().charAt(0).toUpperCase() || '🙂'}</T>}
            </View>
            <View style={{ position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="camera-outline" size={15} color="#135C45" /></View>
          </Tap>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={21} w="black" color="#fff" numberOfLines={1}>{data.name || t('profile')}</T>
            {!!data.place && <T size={13} color="#D5E8DF">{flag(data.place.country)} {data.place.district}</T>}
            <T size={12} w="bold" color="#E9CD85">{me.google ? `✓ ${t('googleOn')}` : t('guest')}</T>
          </View>
          <Tap label={t('editName')} onPress={() => setNaming(naming === null ? data.name : null)} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}><Icon name={naming === null ? 'pencil-outline' : 'close'} size={20} color="#fff" /></Tap>
        </View>
        {naming !== null && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput {...field} style={[field.style, { flex: 1 }]} accessibilityLabel={t('yourName')} value={naming} onChangeText={setNaming} placeholder={t('yourName')} maxLength={24} autoFocus onSubmitEditing={saveName} />
            <Chip label={t('saveName')} onPress={saveName} />
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([[t('streak'), streak(data)], [t('totalAll'), all], [t('fridayBadges'), badges(data).total]] as [string, number][]).map(([l, v]) => (
            <View key={l} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center' }}>
              <T size={22} w="black" color="#fff" numberOfLines={1}>{v}</T>
              <T size={11} color="#D5E8DF" style={{ textAlign: 'center' }}>{l}</T>
            </View>
          ))}
        </View>
      </LinearGradient>
      {problemLine}
      {!me.google && <AccountCard />}
      <Card>
        <T w="black">{t('week')}</T>
        <View style={{ flexDirection: 'row', height: 140, gap: 8, alignItems: 'flex-end' }}>
          {week.map(w => (
            <View key={w.d.getDate()} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <T size={10} color={c.muted}>{w.v || ''}</T>
              <View style={{ width: '100%', height: Math.max(4, (w.v / max) * 90), borderRadius: 8, backgroundColor: w.v ? c.green : c.soft }} />
              <T size={11} color={c.muted}>{w.d.getDate()}</T>
            </View>
          ))}
        </View>
      </Card>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <Row icon="cog-outline" label={t('settingsWord')} last onPress={() => setSettings(true)} />
      </Card>
    </View>
  );
}
