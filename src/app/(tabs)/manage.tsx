import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { OutageCard } from '@/components/OutageCard';
import { ProblemRow } from '@/components/ProblemRow';
import { Button } from '@/components/ui/Button';
import { Pressable } from '@/components/ui/Pressable';
import { Empty, Screen, Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { STATUS } from '@/lib/catalog';
import { useT } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { scopeOf } from '@/lib/permissions';
import { useData, useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import type { ProblemStatus, StaffRole } from '@/lib/types';

const FILTERS: ProblemStatus[] = ['open', 'in_review', 'resolved'];

export default function ManageScreen() {
  const t = useT();
  const profile = useSession((s) => s.profile)!;
  const { problems, outages, resolutions, refreshProblems, refreshOutages, refreshResolutions } = useData();
  const problemScope = scopeOf(profile, 'problem_manager');
  const reviewScope = scopeOf(profile, 'problem_reviewer');
  const outageScope = scopeOf(profile, 'outage_manager');
  const roles = (['problem_manager', 'problem_reviewer', 'outage_manager'] as StaffRole[]).filter(
    (r) => scopeOf(profile, r).length > 0,
  );
  const [tab, setTab] = useState<StaffRole>(roles[0] ?? 'problem_manager');
  const [filter, setFilter] = useState<ProblemStatus>('open');
  const [refreshing, setRefreshing] = useState(false);

  const queue = useMemo(() => problems.filter((p) => problemScope.includes(p.neighbourhoodId)), [problems, problemScope]);
  const pendingIds = useMemo(
    () => new Set(resolutions.filter((r) => r.status === 'pending').map((r) => r.problemId)),
    [resolutions],
  );
  const reviewQueue = useMemo(
    () => problems.filter((p) => reviewScope.includes(p.neighbourhoodId) && pendingIds.has(p.id)),
    [problems, reviewScope, pendingIds],
  );
  const awaitingInScope = queue.filter((p) => pendingIds.has(p.id)).length;
  const managedOutages = outages.filter((o) => outageScope.includes(o.neighbourhoodId));

  return (
    <Screen
      eyebrow={t.manage.eyebrow}
      title={t.manage.title}
      subtitle={roles.map((r) => t.roles[r]).join(' · ')}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await Promise.all([refreshProblems(), refreshOutages(), refreshResolutions()]);
        setRefreshing(false);
      }}
    >
      {roles.length > 1 ? (
        <View style={styles.segment}>
          {roles.map((r) => (
            <Pressable
              key={r}
              haptic="selection"
              onPress={() => setTab(r)}
              style={[styles.segmentItem, tab === r && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, tab === r && { color: colors.white }]}>{t.roles[r]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {tab === 'problem_manager' && problemScope.length > 0 ? (
        <>
          <Text variant="caption">
            {t.manage.responsibleFor(problemScope.map((n) => getNeighbourhood(n).name).join(', '))}
            {awaitingInScope ? ` · ${t.manage.awaiting(awaitingInScope)}` : ''}
          </Text>
          <View style={styles.filters}>
            {FILTERS.map((s) => {
              const n = queue.filter((p) => p.status === s).length;
              const active = filter === s;
              return (
                <Pressable
                  key={s}
                  haptic="selection"
                  onPress={() => setFilter(s)}
                  style={[styles.filter, active && { backgroundColor: STATUS[s].color, borderColor: STATUS[s].color }]}
                >
                  <Text style={[styles.filterCount, { color: active ? colors.white : STATUS[s].color }]}>{n}</Text>
                  <Text style={[styles.filterLabel, active && { color: colors.white }]}>{t.status[s]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Animated.View layout={LinearTransition} style={{ gap: 10 }}>
            {queue.filter((p) => p.status === filter).length ? (
              queue
                .filter((p) => p.status === filter)
                .map((p) => (
                  <Animated.View key={p.id} entering={FadeIn}>
                    <ProblemRow problem={p} />
                  </Animated.View>
                ))
            ) : (
              <Empty text={t.manage.emptyStatus(t.status[filter])} />
            )}
          </Animated.View>
        </>
      ) : null}

      {tab === 'problem_reviewer' && reviewScope.length > 0 ? (
        <>
          <Text variant="caption">
            {t.manage.responsibleFor(reviewScope.map((n) => getNeighbourhood(n).name).join(', '))}
          </Text>
          <Animated.View layout={LinearTransition} style={{ gap: 10 }}>
            {reviewQueue.length ? (
              reviewQueue.map((p) => (
                <Animated.View key={p.id} entering={FadeIn}>
                  <ProblemRow problem={p} />
                </Animated.View>
              ))
            ) : (
              <Empty text={t.manage.noPending} />
            )}
          </Animated.View>
        </>
      ) : null}

      {tab === 'outage_manager' && outageScope.length > 0 ? (
        <>
          <Button
            label={t.manage.newOutage}
            icon="plus"
            variant="ink"
            onPress={() => router.push('/outage/edit')}
          />
          <Section title={t.manage.records(outageScope.map((n) => getNeighbourhood(n).name).join(', '))}>
            {managedOutages.length ? (
              managedOutages.map((o) => <OutageCard key={o.id} outage={o} showNeighbourhood />)
            ) : (
              <Empty text={t.manage.noOutages} />
            )}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  segmentItem: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: colors.ink },
  segmentText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  filters: { flexDirection: 'row', gap: 8 },
  filter: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    gap: 2,
  },
  filterCount: { fontFamily: fonts.display, fontSize: 22, fontVariant: ['tabular-nums'] },
  filterLabel: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.inkSoft },
});
