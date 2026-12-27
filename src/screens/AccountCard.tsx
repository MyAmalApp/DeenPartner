import { useState } from 'react';
import { account, canGoogle, google, signOut, taken } from '../auth';
import { joinRanking, sync } from '../api';
import { restore } from '../restore';
import { initial, useApp } from '../store';
import { Card, Chip, T } from '../ui';

export default function AccountCard() {
  const { c, t, data, update, replace, me, refreshMe, authError } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(authError === 'taken' ? '' : authError);
  const [conflict, setConflict] = useState(authError === 'taken');
  const [leaving, setLeaving] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); } catch (e) {
      const m = (e as Error).message;
      if (taken(m)) setConflict(true); else setError(m);
    }
    setBusy(false);
  };
  // Guest to Google: the same account, so nothing is lost.
  const save = () => run(async () => {
    if (!canGoogle) return setError(t('googleNeedsDb'));
    // The guest account must exist before Google can be added to it.
    await joinRanking(data);
    if (await google(true)) await refreshMe();
  });
  // Another account already has this Google address: move this phone to it.
  const use = () => run(async () => {
    if (!(await google(false))) return;
    const a = await account();
    if (a) { const next = restore(data, a); replace(() => next); await sync(next); }
    setConflict(false); await refreshMe();
  });
  return (
    <Card>
      <T w="black">{t('account')}</T>
      {me.google ? (
        <>
          <T color={c.green} w="bold">✓ {t('googleOn')}{me.email ? ` · ${me.email}` : ''}</T>
          <T size={12} color={c.muted}>{t('googleKeeps')}</T>
          {leaving && <T size={12} color={c.goldText}>{t('signOutWarn')}</T>}
          <Chip label={t(leaving ? 'signOutSure' : 'signOut')} on={leaving} onPress={() => {
            if (!leaving) return setLeaving(true);
            run(async () => { await sync(data).catch(() => { throw new Error(t('noNet')); }); await signOut(); update(d => ({ ...initial(), lang: d.lang, dark: d.dark })); await refreshMe(); });
          }} />
        </>
      ) : (
        <>
          <T w="bold" color={c.goldText}>{t('guest')}</T>
          <T size={12} color={c.muted}>{t('guestWarn')}</T>
          {conflict ? (
            <>
              <T size={12} color={c.goldText}>{t('googleTaken')}</T>
              <Chip label={t('googleUseThat')} on onPress={use} />
            </>
          ) : <Chip label={t('googleSave')} on onPress={save} />}
        </>
      )}
      {!!error && <T size={12} color={c.goldText}>{error}</T>}
    </Card>
  );
}
