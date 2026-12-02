import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { backend } from '@/lib/backend';
import { OUTAGE } from '@/lib/catalog';
import { formatDayTime, outagePhase } from '@/lib/format';
import { errorText, useT } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { canManageOutage } from '@/lib/permissions';
import { useData, useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';

export default function OutageDetail() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const outage = useData((s) => s.outages.find((o) => o.id === id));
  const [busy, setBusy] = useState<'end' | 'delete' | null>(null);

  if (!outage) {
    return (
      <View style={styles.missing}>
        <Text variant="body">{t.outageScreen.gone}</Text>
      </View>
    );
  }

  const meta = OUTAGE[outage.type];
  const phase = outagePhase(outage);
  const canManage = canManageOutage(profile, outage.neighbourhoodId);

  function confirm(kind: 'end' | 'delete') {
    const copy =
      kind === 'end'
        ? { title: t.outageScreen.endTitle, body: t.outageScreen.endBody, action: t.outageScreen.endConfirm }
        : { title: t.outageScreen.deleteTitle, body: t.outageScreen.deleteBody, action: t.outageScreen.deleteConfirm };
    Alert.alert(copy.title, copy.body, [
      { text: t.common.cancel, style: 'cancel' },
      { text: copy.action, style: 'destructive', onPress: () => run(kind) },
    ]);
  }

  async function run(kind: 'end' | 'delete') {
    if (!outage) return;
    setBusy(kind);
    try {
      if (kind === 'end') {
        useData.getState().upsertOutage(await backend.closeOutage(outage.id));
      } else {
        await backend.deleteOutage(outage.id);
        useData.getState().removeOutage(outage.id);
        router.back();
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(errorText(e, t, 'actionFailed'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.hero, { backgroundColor: meta.soft }]}>
        <View style={[styles.icon, { backgroundColor: meta.color }]}>
          <Icon name={meta.sf} size={26} color={colors.white} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="eyebrow" color={meta.color}>
            {phase === 'active' ? t.phase.active : phase === 'upcoming' ? t.phase.planned : t.phase.ended}
          </Text>
          <Text variant="title">{t.outage[outage.type]}</Text>
          <Text variant="caption" color={colors.ink}>
            {t.hood.full(getNeighbourhood(outage.neighbourhoodId).name)} ·{' '}
            {outage.area ? t.outageScreen.areaDrawn : t.outageScreen.areaWhole}
          </Text>
        </View>
      </View>

      <View style={styles.times}>
        <TimeCell label={t.outageScreen.starts} value={formatDayTime(outage.startsAt)} />
        <View style={styles.divider} />
        {outage.closedAt ? (
          <TimeCell label={t.outageScreen.endedAt} value={formatDayTime(outage.closedAt)} />
        ) : (
          <TimeCell
            label={t.outageScreen.estimatedEnd}
            value={outage.endsAt ? formatDayTime(outage.endsAt) : t.outageScreen.notAnnounced}
            muted={!outage.endsAt}
          />
        )}
      </View>

      <Text style={styles.desc}>{outage.description}</Text>

      <Text variant="caption">
        {t.outageScreen.updated(formatDayTime(outage.updatedAt))}
      </Text>

      {canManage ? (
        <View style={{ gap: 10 }}>
          <Button
            label={t.outageScreen.update}
            variant="ink"
            icon="calendar"
            disabled={!!busy}
            onPress={() => router.push({ pathname: '/outage/edit', params: { id: outage.id } })}
          />
          {phase !== 'ended' ? (
            <Button
              label={t.outageScreen.end}
              variant="secondary"
              icon="stop.circle.fill"
              loading={busy === 'end'}
              disabled={!!busy}
              onPress={() => confirm('end')}
            />
          ) : null}
          <Button
            label={t.outageScreen.delete}
            variant="ghost"
            icon="trash.fill"
            loading={busy === 'delete'}
            disabled={!!busy}
            onPress={() => confirm('delete')}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

function TimeCell({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text variant="caption">{label}</Text>
      <Text style={[styles.time, muted && { color: colors.inkMuted }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { padding: 20, paddingTop: 28, gap: 20 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.xl },
  icon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  times: {
    flexDirection: 'row',
    gap: 14,
    padding: 16,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  divider: { width: 1, backgroundColor: colors.line },
  time: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  desc: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.ink },
});
