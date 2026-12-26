import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { dayKey, emptyDay, offset, toggle, useApp } from '../store';
import { Bar, Card, Check, Chip, T, Tap } from '../ui';
import { useField } from './Worship';

export default function Planner() {
  const { c, t, data, today, update, updateDay } = useApp();
  const field = useField();
  const [sel, setSel] = useState(0);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [daily, setDaily] = useState(false);
  const key = dayKey(offset(sel));
  const d0 = { ...emptyDay(), ...data.days[key] };
  const items = [...data.routines, ...d0.tasks].sort((a, b) => (a.time || '~').localeCompare(b.time || '~'));
  const done = items.filter(x => d0.done.includes(x.id)).length;
  const add = () => {
    if (!title.trim()) return;
    const task = { id: `${Date.now()}-${Math.random()}`, title: title.trim(), time: time.trim() || undefined };
    if (daily) update(d => ({ ...d, routines: [...d.routines, task] }));
    else updateDay(d => ({ ...d, tasks: [...d.tasks, task] }), key);
    setTitle(''); setTime(''); setDaily(false);
  };
  const remove = (id: string) => {
    update(d => ({ ...d, routines: d.routines.filter(x => x.id !== id) }));
    updateDay(d => ({ ...d, tasks: d.tasks.filter(x => x.id !== id), done: d.done.filter(x => x !== id) }), key);
  };
  return (
    <View style={{ gap: 14 }} key={today}>
      <T size={26} w="black">{t('planner')}</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[-3, -2, -1, 0, 1, 2, 3].map(n => {
          const d = offset(n), on = n === sel;
          return (
            <Tap key={n} label={d.toDateString()} onPress={() => setSel(n)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 16, gap: 2, backgroundColor: on ? c.green : c.card, borderWidth: 1, borderColor: n === 0 ? c.gold : c.line }}>
              <T size={10} color={on ? c.onGreen : c.muted}>{d.toLocaleDateString(data.lang === 'en' ? 'en-US' : 'bn-BD', { weekday: 'short' })}</T>
              <T size={16} w="black" color={on ? c.onGreen : c.text}>{d.getDate()}</T>
            </Tap>
          );
        })}
      </View>
      <Card>
        <Bar value={done} max={items.length} />
        <View>
          {items.length === 0 && <T color={c.muted}>{t('empty')}</T>}
          {items.map((x, i) => <Check key={x.id} label={x.title} sub={[x.time, data.routines.some(r => r.id === x.id) ? t('daily') : ''].filter(Boolean).join(' · ')} on={d0.done.includes(x.id)} last={i === items.length - 1}
            onPress={() => sel <= 0 && updateDay(d => ({ ...d, done: toggle(d.done, x.id) }), key)} onRemove={() => remove(x.id)} />)}
        </View>
      </Card>
      <Card>
        <TextInput {...field} value={title} onChangeText={setTitle} placeholder={t('newTask')} onSubmitEditing={add} />
        <TextInput {...field} value={time} onChangeText={setTime} placeholder={t('time')} maxLength={5} />
        <View style={{ flexDirection: 'row', gap: 8 }}><Chip label={t('daily')} on={daily} onPress={() => setDaily(!daily)} /><Chip grow label={t('add')} onPress={add} /></View>
      </Card>
      <Card>
        <T w="black">{t('reflection')}</T>
        <TextInput {...field} multiline value={d0.note} onChangeText={note => updateDay(d => ({ ...d, note }), key)} placeholder={t('reflectHint')} style={[field.style, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]} />
        <T size={12} color={c.muted}>{t('private')}</T>
      </Card>
    </View>
  );
}
