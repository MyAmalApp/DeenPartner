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
  const [auto, setAuto] = useState(() => lockCounter?.auto?.() ?? false);
  // Set while the person is in the phone's settings giving the permission.
  const [waiting, setWaiting] = useState(false);
  const on = running === id;
  // The counter can also be closed from its notification.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active' || !lockCounter) return;
      setRunning(lockCounter.running()); setVolume(lockCounter.volume());
      if (waiting && lockCounter.canOverlay?.()) { lockCounter.setAuto!(true); setAuto(true); setWaiting(false); }
    });
    return () => sub.remove();
  }, [waiting]);
  useEffect(() => { if (on) lockCounter?.setBase(id, count); }, [on, id, count]);
  if (!lockCounter) return null;
  const start = async (useVolume: boolean) => {
    if (!(await allowNotifications())) { setDenied(true); return false; }
    lockCounter!.start(id, label, count, useVolume);
    setRunning(id); setVolume(useVolume); setDenied(false);
    return true;
  };
  const toggleAuto = async () => {
    if (auto) { lockCounter!.setAuto!(false); return setAuto(false); }
    // The counter has to be on for it to come up.
    if (!on && !(await start(volume))) return;
    if (!lockCounter!.canOverlay!()) { setWaiting(true); return lockCounter!.askOverlay!(); }
    lockCounter!.setAuto!(true); setAuto(true);
  };
  return (
    <Card>
      <T w="black">{t('lockTitle')}</T>
      <Chip on label={t('lockOpen')} onPress={async () => { if (on || await start(volume)) lockCounter!.open(); }} />
      <Chip on={on} label={`${on ? '✓ ' : ''}${t('lockOn')}`} onPress={() => { if (!on) return void start(volume); lockCounter!.stop(); setRunning(''); }} />
      <Chip on={volume} label={`${volume ? '✓ ' : ''}${t('lockVolume')}`} onPress={() => (on ? void start(!volume) : setVolume(!volume))} />
      {!!lockCounter.setAuto && <Chip on={auto && on} label={`${auto && on ? '✓ ' : ''}${t('lockAuto')}`} onPress={toggleAuto} />}
      {waiting && <T size={12} w="bold" color={c.goldText}>{t('lockAllow')}</T>}
      <T size={12} color={c.muted}>{t('lockNote')}</T>
      {denied && <T size={12} w="bold" color={c.goldText}>{t('lockDenied')}</T>}
    </Card>
  );
}
