import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { OUTAGE } from '@/lib/catalog';
import { formatDayTime, outagePhase } from '@/lib/format';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { canManageOutage } from '@/lib/permissions';
import { useData, useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';

export default function OutageDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const outage = useData((s) => s.outages.find((o) => o.id === id));

  if (!outage) {
    return (
      <View style={styles.missing}>
        <Text variant="body">Bu kesinti kaydı artık görüntülenemiyor.</Text>
      </View>
    );
  }

  const meta = OUTAGE[outage.type];
  const phase = outagePhase(outage.startsAt, outage.endsAt);

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.hero, { backgroundColor: meta.soft }]}>
        <View style={[styles.icon, { backgroundColor: meta.color }]}>
          <Icon name={meta.sf} size={26} color={colors.white} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="eyebrow" color={meta.color}>
            {phase === 'active' ? 'Devam ediyor' : phase === 'upcoming' ? 'Planlı kesinti' : 'Sona erdi'}
          </Text>
          <Text variant="title">{meta.label}</Text>
          <Text variant="caption" color={colors.ink}>
            {getNeighbourhood(outage.neighbourhoodId).name} Mahallesi
          </Text>
        </View>
      </View>

      <View style={styles.times}>
        <TimeCell label="Başlangıç" value={formatDayTime(outage.startsAt)} />
        <View style={styles.divider} />
        <TimeCell
          label="Tahmini bitiş"
          value={outage.endsAt ? formatDayTime(outage.endsAt) : 'Bildirilmedi'}
          muted={!outage.endsAt}
        />
      </View>

      <Text style={styles.desc}>{outage.description}</Text>

      <Text variant="caption">
        Son güncelleme {formatDayTime(outage.updatedAt)}. Bilgi, kesinti yönetimi yetkilisi tarafından girilmiştir.
      </Text>

      {canManageOutage(profile, outage.neighbourhoodId) ? (
        <Button
          label="Kaydı güncelle"
          variant="ink"
          icon="calendar"
          onPress={() => router.push({ pathname: '/outage/edit', params: { id: outage.id } })}
        />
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
