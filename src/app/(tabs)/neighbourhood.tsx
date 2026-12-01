import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OutageCard } from '@/components/OutageCard';
import { ProblemRow } from '@/components/ProblemRow';
import { Empty, Screen, Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { STATUS } from '@/lib/catalog';
import { formatToday } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { useData, useSession } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { ProblemStatus } from '@/lib/types';
import { isOutageListed } from '@/lib/visibility';

export default function NeighbourhoodScreen() {
  const t = useT();
  const profile = useSession((s) => s.profile)!;
  const { problems, outages, refreshProblems, refreshOutages } = useData();
  const [refreshing, setRefreshing] = useState(false);
  const hood = getNeighbourhood(profile.neighbourhoodId);

  const mine = problems.filter((p) => p.mine);
  const local = problems.filter((p) => p.neighbourhoodId === hood.id && !p.mine);
  // Sakin yalnızca kendi kayıt adresinin kesintilerini görür (sunucuda da RLS ile süzülür).
  // Biten kesinti, bitişinden sonraki 24 saat boyunca listede kalır.
  const hoodOutages = outages.filter((o) => o.neighbourhoodId === hood.id && isOutageListed(o));
  const counts = (['open', 'in_review', 'resolved'] as ProblemStatus[]).map((s) => ({
    s,
    n: problems.filter((p) => p.neighbourhoodId === hood.id && p.status === s).length,
  }));

  return (
    <Screen
      eyebrow={formatToday()}
      title={hood.name}
      subtitle={t.neighbourhood.subtitle(hood.district)}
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
            <Text variant="caption">{t.status[s]}</Text>
          </View>
        ))}
      </View>

      <Section title={t.neighbourhood.outages}>
        {hoodOutages.length ? (
          hoodOutages.map((o) => <OutageCard key={o.id} outage={o} />)
        ) : (
          <Empty text={t.neighbourhood.noOutages(hood.name)} />
        )}
      </Section>

      <Section title={t.neighbourhood.mine}>
        {mine.length ? (
          mine.map((p) => <ProblemRow key={p.id} problem={p} mine />)
        ) : (
          <Empty text={t.neighbourhood.noMine} />
        )}
      </Section>

      <Section title={t.neighbourhood.recent}>
        {local.length ? local.slice(0, 12).map((p) => <ProblemRow key={p.id} problem={p} />) : <Empty text={t.neighbourhood.quiet} />}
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
