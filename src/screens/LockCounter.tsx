import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { allowNotifications, lockCounter } from '../lockCounter';
import { useApp } from '../store';
import { Card, Chip, T } from '../ui';

export default function LockCounter({ id, label, count }: { id: string; label: string; count: number }) {
  const { c, t } = useApp();
  const [running, setRunning] = useState(() => lockCounter?.running() ?? '');
  const [volume, setVolume] = useState(() => lockCounter?.volume() ?? false);
  const [denied, setDenied] = useState(false);
  const on = running === id;
  // The counter can also be closed from its notification.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') setRunning(lockCounter?.running() ?? ''); });
    return () => sub.remove();
  }, []);
  useEffect(() => { if (on) lockCounter?.setBase(id, count); }, [on, id, count]);
  if (!lockCounter) return null;
  const start = async (useVolume: boolean) => {
    if (!(await allowNotifications())) { setDenied(true); return false; }
    lockCounter!.start(id, label, count, useVolume);
    setRunning(id); setVolume(useVolume); setDenied(false);
    return true;
  };
  return (
    <Card>
      <T w="black">{t('lockTitle')}</T>
      <Chip on label={t('lockOpen')} onPress={async () => { if (on || await start(volume)) lockCounter!.open(); }} />
      <Chip on={on} label={`${on ? '✓ ' : ''}${t('lockOn')}`} onPress={() => { if (!on) return void start(volume); lockCounter!.stop(); setRunning(''); }} />
      <Chip on={volume} label={`${volume ? '✓ ' : ''}${t('lockVolume')}`} onPress={() => (on ? void start(!volume) : setVolume(!volume))} />
      <T size={12} color={c.muted}>{t('lockNote')}</T>
      {denied && <T size={12} w="bold" color={c.goldText}>{t('lockDenied')}</T>}
    </Card>
  );
}
