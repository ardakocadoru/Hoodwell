import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OutageCard } from '@/components/OutageCard';
import { ProblemRow } from '@/components/ProblemRow';
import { Empty, Screen, Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { STATUS } from '@/lib/catalog';
import { formatToday, outagePhase } from '@/lib/format';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { useData, useSession } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { ProblemStatus } from '@/lib/types';

export default function NeighbourhoodScreen() {
  const profile = useSession((s) => s.profile)!;
  const { problems, outages, refreshProblems, refreshOutages } = useData();
  const [refreshing, setRefreshing] = useState(false);
  const hood = getNeighbourhood(profile.neighbourhoodId);

  const mine = problems.filter((p) => p.createdBy === profile.id);
  const local = problems.filter((p) => p.neighbourhoodId === hood.id && p.createdBy !== profile.id);
  // Sakin yalnızca kendi kayıt adresinin kesintilerini görür (sunucuda da RLS ile süzülür).
  const hoodOutages = outages.filter(
    (o) => o.neighbourhoodId === hood.id && outagePhase(o.startsAt, o.endsAt) !== 'ended',
  );
  const counts = (['open', 'in_review', 'resolved'] as ProblemStatus[]).map((s) => ({
    s,
    n: problems.filter((p) => p.neighbourhoodId === hood.id && p.status === s).length,
  }));

  return (
    <Screen
      eyebrow={formatToday()}
      title={hood.name}
      subtitle={`${hood.district} · kayıtlı mahallen`}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await Promise.all([refreshProblems(), refreshOutages()]);
        setRefreshing(false);
      }}
    >
      <View style={styles.stats}>
        {counts.map(({ s, n }) => (
          <View key={s} style={styles.stat}>
            <Text variant="number" color={STATUS[s].color}>
              {n}
            </Text>
            <Text variant="caption">{STATUS[s].label}</Text>
          </View>
        ))}
      </View>

      <Section title="Kesintiler">
        {hoodOutages.length ? (
          hoodOutages.map((o) => <OutageCard key={o.id} outage={o} />)
        ) : (
          <Empty text={`${hood.name} için planlı ya da devam eden su veya elektrik kesintisi yok.`} />
        )}
      </Section>

      <Section title="Bildirimlerim">
        {mine.length ? (
          mine.map((p) => <ProblemRow key={p.id} problem={p} mine />)
        ) : (
          <Empty text="Henüz bildirim yapmadın. Haritadan “Sorun bildir” ile başlayabilirsin." />
        )}
      </Section>

      <Section title="Mahallede son bildirimler">
        {local.length ? local.slice(0, 12).map((p) => <ProblemRow key={p.id} problem={p} />) : <Empty text="Şimdilik sakin." />}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 14,
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
});
