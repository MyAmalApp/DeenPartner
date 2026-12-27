import { useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import { deleteAccount } from '../api';
import { CATS } from '../compete';
import { PlaceFields } from './Welcome';
import AccountCard from './AccountCard';
import { DEEDS } from '../data';
import { dayKey, initial, offset, streak, toggle, total, useApp } from '../store';
import { Card, Check, Chip, Icon, T, Tap } from '../ui';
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

export function Profile() {
  const { c, t, data, update, refreshMe } = useApp();
  const [moving, setMoving] = useState(data.place ?? { country: 'BD', district: '' });
  const hidden = data.hidden ?? [];
  const [armed, setArmed] = useState(false);
  const [failed, setFailed] = useState(false);
  const week = [-6, -5, -4, -3, -2, -1, 0].map(n => ({ d: offset(n), v: total(data.days[dayKey(offset(n))]) }));
  const max = Math.max(1, ...week.map(w => w.v));
  const all = Object.values(data.days).reduce((a, d) => a + total(d), 0);
  return (
    <View style={{ gap: 14 }}>
      <T size={26} w="black">{t('profile')}</T>
      <AccountCard />
      <Card>
        <T w="black">{t('privacyTitle')}</T>
        <T size={12} color={c.muted}>{t('privacyNote')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATS.map(x => <Chip key={x} on={hidden.includes(x)} label={`${hidden.includes(x) ? '🔒 ' : ''}${t(x)}`} onPress={() => update(d => ({ ...d, hidden: hidden.includes(x) ? hidden.filter(y => y !== x) : [...hidden, x] }))} />)}
        </View>
        <PlaceFields country={moving.country} district={moving.district} onChange={(country, district) => {
          setMoving({ country, district });
          if (district.trim().length >= 2) update(d => ({ ...d, place: { country, district: district.trim() } }));
        }} />
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([[t('streak'), streak(data)], [t('totalAll'), all]] as [string, number][]).map(([l, v]) => <Card key={l} style={{ flex: 1, gap: 2 }}><T size={28} w="black" color={c.green}>{v}</T><T size={12} color={c.muted}>{l}</T></Card>)}
      </View>
      <Card>
        <T w="black">{t('week')}</T>
        <View style={{ flexDirection: 'row', height: 150, gap: 8, alignItems: 'flex-end' }}>
          {week.map(w => (
            <View key={w.d.getDate()} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <T size={10} color={c.muted}>{w.v || ''}</T>
              <View style={{ width: '100%', height: Math.max(4, (w.v / max) * 100), borderRadius: 8, backgroundColor: w.v ? c.green : c.soft }} />
              <T size={11} color={c.muted}>{w.d.getDate()}</T>
            </View>
          ))}
        </View>
      </Card>
      <Card>
        <T w="black">{t('settings')}</T>
        <Chip label={t('language')} onPress={() => update(d => ({ ...d, lang: d.lang === 'en' ? 'bn' : 'en' }))} />
        <Chip label={t('darkMode')} on={data.dark} onPress={() => update(d => ({ ...d, dark: !d.dark }))} />
        <Chip label={t('export')} onPress={() => { Share.share({ message: JSON.stringify(data) }).catch(() => {}); }} />
        <Chip label={t(armed ? 'confirm' : 'erase')} on={armed} onPress={() => {
          if (!armed) return setArmed(true);
          setArmed(false);
          // Erase the phone only after the online account is gone, so a failed request can be retried.
          deleteAccount().then(() => { update(d => ({ ...initial(), lang: d.lang, dark: d.dark })); refreshMe(); }, () => setFailed(true));
        }} />
        {failed && <T color={c.goldText}>{t('noNet')}</T>}
        <T size={12} color={c.muted}>{t('private')}</T>
      </Card>
    </View>
  );
}
