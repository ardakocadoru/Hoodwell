import { Alert, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { discardRejectedProblems, useProblemSync } from '@/lib/problem-sync';
import { colors, radius } from '@/lib/theme';

export function OfflineStatus() {
  const t = useT();
  const offline = useProblemSync((state) => state.online === false);
  const entries = useProblemSync((state) => state.entries);
  const photoWarning = useProblemSync((state) => state.photoWarning);
  const errors = entries.flatMap((item) => item.error ? [item.error] : []);
  const pending = entries.length - errors.length;
  const summary = [
    offline ? t.offline.label : '',
    pending ? t.offline.pending(pending) : '',
    errors.length ? t.offline.failed(errors.length) : '',
  ].filter(Boolean).join(' · ');

  if (!summary && !photoWarning) return null;

  function showErrors() {
    const reasons = [...new Set(errors)].map((key) => t.errors[key]);
    Alert.alert(t.offline.failed(errors.length), reasons.join('\n'), [
      { text: t.common.close, style: 'cancel' },
      {
        text: t.offline.discard,
        style: 'destructive',
        onPress: () => void discardRejectedProblems().catch(() => Alert.alert(t.errors.actionFailed)),
      },
    ]);
  }

  return (
    <View style={styles.banner}>
      {summary ? (
        <Pressable
          style={styles.row}
          disabled={!errors.length}
          onPress={showErrors}
          accessibilityLiveRegion="polite"
        >
          <Icon name="exclamationmark.triangle.fill" size={14} color={colors.brand} />
          <Text variant="caption" color={colors.ink} style={styles.message}>{summary}</Text>
        </Pressable>
      ) : null}
      {photoWarning ? (
        <Pressable
          style={styles.row}
          onPress={() => useProblemSync.setState({ photoWarning: false })}
          accessibilityLabel={t.photo.partialFail + ' ' + t.common.close}
        >
          <Text variant="caption" color={colors.ink} style={styles.message}>{t.photo.partialFail}</Text>
          <Icon name="xmark" size={12} color={colors.inkMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: 5,
    borderRadius: radius.md,
    padding: 8,
    backgroundColor: colors.paper,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  message: { flex: 1 },
});
