import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { allowMicrophone, lockCounter } from '../lockCounter';
import { useApp } from '../store';
import { Card, Chip, T } from '../ui';
import { Pledge } from './Worship';

// Counts by ear while this page is open. Nothing is added until the person checks the number.
export default function VoiceCounter({ onAdd }: { onAdd: (n: number) => void }) {
  const { c, t } = useApp();
  const [listening, setListening] = useState(false);
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState<'' | 'voiceDenied' | 'voiceFailed' | 'voiceNone'>('');
  const [check, setCheck] = useState(0); // the number waiting for a yes

  const finish = () => {
    const heard = lockCounter?.stopVoice?.() ?? 0;
    setListening(false); setCheck(heard);
    if (!heard) setMessage('voiceNone');
  };
  useEffect(() => {
    if (!listening) return;
    const timer = setInterval(() => setCount(lockCounter?.voiceCount?.() ?? 0), 300);
    // The phone stops listening when the app leaves the screen.
    const sub = AppState.addEventListener('change', state => { if (state === 'background') finish(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [listening]);
  useEffect(() => () => { lockCounter?.stopVoice?.(); }, []);

  if (!lockCounter?.startVoice) return null;
  const start = async () => {
    setMessage(''); setCheck(0); setCount(0);
    if (!(await allowMicrophone())) return setMessage('voiceDenied');
    if (!lockCounter?.startVoice?.()) return setMessage('voiceFailed');
    setListening(true);
  };
  return (
    <Card>
      <T w="black">{t('voiceTitle')}</T>
      {listening ? <>
        <T size={52} w="black" color={c.green} style={{ textAlign: 'center' }}>{count}</T>
        <T w="bold" color={c.goldText} style={{ textAlign: 'center' }}>{t('voiceListening')}</T>
        <Chip on label={t('voiceStop')} onPress={finish} />
      </> : check > 0 ? <>
        <T size={12} color={c.muted} style={{ textAlign: 'center' }}>{t('voiceCheck')}</T>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          {[-10, -1, 1].map(n => <Chip key={n} label={n > 0 ? `+${n}` : `−${-n}`} onPress={() => setCheck(x => Math.max(0, x + n))} />)}
        </View>
        <Pledge amount={check} onYes={() => { onAdd(check); setCheck(0); }} onNo={() => setCheck(0)} />
      </> : <Chip label={t('voiceStart')} onPress={start} />}
      {!!message && <T size={12} w="bold" color={c.goldText}>{t(message)}</T>}
      <T size={12} color={c.muted}>{t('voiceNote')}</T>
    </Card>
  );
}
