import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLang, useT } from '@/lib/i18n';
import { enablePush, pushSupported, readPushState, type PushState } from '@/lib/push';
import { useSession } from '@/lib/store';
import { colors } from '@/lib/theme';

export function PushSettings({ userId }: { userId: string }) {
  const t = useT();
  const lang = useLang((state) => state.lang);
  const [state, setState] = useState<PushState>('off');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!pushSupported) return;
    let mounted = true;
    function refresh() {
      void readPushState(userId).then((next) => mounted && setState(next)).catch(() => undefined);
    }
    refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [userId]);

  if (!pushSupported) return null;

  async function enable() {
    setBusy(true);
    setFailed(false);
    try {
      if (state === 'blocked') {
        await Linking.openSettings();
      } else {
        setState(await enablePush(userId, lang, () => useSession.getState().profile?.id === userId));
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={t.push.title}>
      <Text variant="caption">{t.push.description}</Text>
      {failed ? <Text variant="caption" color={colors.open}>{t.push.failed}</Text> : null}
      {state === 'on' ? (
        <Text variant="bodyStrong" color={colors.resolved}>{t.push.enabled}</Text>
      ) : (
        <Button
          label={state === 'blocked' ? t.push.settings : t.push.enable}
          variant="secondary"
          icon="bell"
          size="md"
          loading={busy}
          onPress={enable}
        />
      )}
    </Section>
  );
}
