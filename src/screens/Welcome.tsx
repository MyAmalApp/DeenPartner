import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { account, canGoogle, google, taken } from '../auth';
import { CATS } from '../compete';
import { restore } from '../restore';
import { BD_DISTRICTS, COUNTRIES } from '../districts';
import { useApp } from '../store';
import { Card, Chip, Select, T } from '../ui';
import { useField } from './Worship';

export const flag = (code: string) => String.fromCodePoint(...[...code].map(x => 127397 + x.charCodeAt(0)));

export function PlaceFields({ country, district, onChange }: { country: string; district: string; onChange: (country: string, district: string) => void }) {
  const { t } = useApp();
  const field = useField();
  return (
    <>
      <Select label={t('country')} value={country} options={COUNTRIES.map(([id, name]) => ({ id, name: `${flag(id)} ${name}` }))} onChange={x => onChange(x, '')} />
      {country === 'BD'
        ? <Select label={t('district')} value={district} placeholder={t('pickDistrict')} search={t('searchDistrict')} options={BD_DISTRICTS.map(d => ({ id: d, name: d }))} onChange={d => onChange(country, d)} />
        : <TextInput {...field} value={district} onChangeText={d => onChange(country, d.slice(0, 40))} placeholder={t('district')} />}
    </>
  );
}

// Shown once. Everyone is ranked, so people are told what others will see before they start.
export default function Welcome() {
  const { c, t, data, update, replace, me, refreshMe, authError } = useApp();
  const field = useField();
  const inset = useSafeAreaInsets();
  const [name, setName] = useState(data.name);
  const [place, setPlace] = useState({ country: 'BD', district: '' });
  const [hide, setHide] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // An existing account brings its name and district, which opens the app. A new one still picks them below.
  const withGoogle = async () => {
    if (busy) return;
    if (!canGoogle) return setError(t('googleNeedsDb'));
    setBusy(true); setError('');
    try {
      if (await google(false)) {
        await refreshMe();
        const a = await account();
        if (a) { setName(a.name); replace(d => restore(d, a)); }
      }
    } catch (e) { const m = (e as Error).message; setError(taken(m) ? t('googleTaken') : m); }
    setBusy(false);
  };
  const start = () => {
    if (!name.trim()) return setError(t('needName'));
    if (place.district.trim().length < 2) return setError(t('pickDistrict'));
    update(d => ({ ...d, name: name.trim(), place: { country: place.country, district: place.district.trim() }, hidden: hide ? [...CATS] : [] }));
  };
  return (
    <ScrollView style={{ backgroundColor: c.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 600, alignSelf: 'center', padding: 16, paddingTop: inset.top + 24, gap: 14 }}>
      <T size={20} w="black" color={c.green} style={{ letterSpacing: 3, textAlign: 'center' }}>DEENPARTNER</T>
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}><Chip label={t('language')} onPress={() => update(d => ({ ...d, lang: d.lang === 'en' ? 'bn' : 'en' }))} /></View>
      {!!authError && <T w="bold" color={c.goldText}>{authError === 'taken' ? t('googleTakenHere') : authError}</T>}
      {me.google ? <T w="bold" color={c.green} style={{ textAlign: 'center' }}>✓ {t('googleOn')} · {me.email}</T> : (
        <Card>
          <Chip label={t('googleContinue')} on onPress={withGoogle} />
          <T size={12} color={c.muted} style={{ textAlign: 'center' }}>{t('orGuest')}</T>
        </Card>
      )}
      <Card>
        <T size={18} w="black">{t('welcomeTitle')}</T>
        <T color={c.muted}>{t('welcomeNote')}</T>
        <TextInput {...field} value={name} onChangeText={v => setName(v.slice(0, 24))} placeholder={t('yourName')} />
        <PlaceFields country={place.country} district={place.district} onChange={(country, district) => setPlace({ country, district })} />
        <Chip label={`${hide ? '✓ ' : ''}${t('hideAll')}`} on={hide} onPress={() => setHide(!hide)} />
        {!!error && <T w="bold" color={c.goldText}>{error}</T>}
        <Chip label={t(me.google ? 'start' : 'startGuest')} on onPress={start} />
        {!me.google && <T size={12} color={c.muted}>{t('guestWarn')}</T>}
      </Card>
    </ScrollView>
  );
}
