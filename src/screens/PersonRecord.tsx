import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { rpc, sync } from '../api';
import { Cat } from '../compete';
import { useApp } from '../store';
import { Card, Chip, T } from '../ui';
import { from, useAction } from './Groups';

type Line = { name: string; category: Cat; this_month: number | null; best: number | null; best_month: string | null; total: number | null; shown: boolean };
const num = (n: number | null) => (n === null ? '🔒' : Number(n).toLocaleString('en-US'));

// A person's month and best month. The database sends the lifetime total only to that person.
export default function PersonRecord({ id }: { id: string }) {
  const { c, t, data } = useApp();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(0);
  const change = useAction();
  useEffect(() => {
    sync(data).then(() => rpc<Line[]>('person_record', { p_user: id, p_month: from(2) })).then(setLines,
      e => setError(/person_record/.test(e.message) ? t('recordNeedSql') : e.message));
  }, [id, data, t, changed]);
  const mine = lines?.some(x => x.total !== null);
  return (
    <Card>
      <T w="black">{t(mine ? 'myRecord' : 'personRecord')}{lines?.[0] && !mine ? ` · ${lines[0].name}` : ''}</T>
      {!!error && <T size={12} color={c.goldText}>{error}</T>}
      {lines?.map(x => (
        <View key={x.category} style={{ gap: 6, padding: 10, borderRadius: 14, backgroundColor: c.soft }}>
          <T w="black">{t(x.category)}{x.category === 'quran' ? ` (${t('uPages')})` : ''}</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([['thisMonthCol', x.this_month], ['bestMonth', x.best], ...(mine ? [['sinceStart', x.total] as const] : [])] as const).map(([k, v]) => (
              <View key={k} style={{ flex: 1, alignItems: 'center' }}>
                <T size={11} color={c.muted}>{t(k)}</T>
                <T size={17} w="black" color={c.green}>{num(v)}</T>
                {k === 'bestMonth' && !!x.best_month && <T size={10} color={c.muted}>{x.best_month.slice(0, 7)}</T>}
              </View>
            ))}
          </View>
        </View>
      ))}
      {mine && <T size={12} color={c.muted}>{t('onlyMeTotal')}</T>}
      {mine && lines && (
        <>
          <Chip on={lines[0].shown} label={`${lines[0].shown ? '✓ ' : ''}${t('showRecord')}`} onPress={() => change.run(async () => { await rpc('set_record_shown', { p_show: !lines[0].shown }); setChanged(n => n + 1); })} />
          {!lines[0].shown && <T size={12} color={c.goldText}>{t('recordHidden')}</T>}
          {!!change.error && <T w="bold" color={c.goldText}>{change.error}</T>}
        </>
      )}
    </Card>
  );
}
