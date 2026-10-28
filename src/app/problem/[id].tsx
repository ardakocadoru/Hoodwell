import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { StatusPill } from '@/components/ui/StatusPill';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { STATUS } from '@/lib/catalog';
import { formatDayTime, timeAgo } from '@/lib/format';
import { errorText, staffLabel, useT } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { canManageProblem, hasRole } from '@/lib/permissions';
import { useData, useSession, useUi } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import type { ProblemStatus, ProblemUpdate } from '@/lib/types';

const FLOW: ProblemStatus[] = ['open', 'in_review', 'resolved'];

export default function ProblemDetail() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const problem = useData((s) => s.problems.find((p) => p.id === id));
  const loaded = useData((s) => s.problemsLoaded);
  const [updates, setUpdates] = useState<ProblemUpdate[] | null>(null);

  useEffect(() => {
    if (!id) return;
    backend.listProblemUpdates(id).then(setUpdates).catch(() => setUpdates([]));
  }, [id, problem?.updatedAt]);

  if (!problem) {
    return (
      <View style={styles.center}>
        {loaded ? (
          <>
            <Icon name="mappin" size={28} color={colors.inkMuted} />
            <Text variant="heading" align="center">
              {t.problem.notFound}
            </Text>
            <Text variant="caption" align="center">
              {t.problem.notFoundHint}
            </Text>
          </>
        ) : (
          <ActivityIndicator color={colors.brand} />
        )}
      </View>
    );
  }

  const hood = getNeighbourhood(problem.neighbourhoodId);
  const mine = problem.mine;
  const canManage = canManageProblem(profile, problem.neighbourhoodId);
  const managerElsewhere = !canManage && hasRole(profile, 'problem_manager');
  const step = FLOW.indexOf(problem.status);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <CategoryBadge category={problem.category} size={58} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text variant="title">{t.categories[problem.category].label}</Text>
            <Text variant="caption">
              {hood.name} · {timeAgo(problem.createdAt)}
              {mine ? ` · ${t.common.yours}` : ''}
            </Text>
          </View>
          <StatusPill status={problem.status} />
        </View>

        <Text style={styles.description}>{problem.description}</Text>

        <View style={styles.stepper} accessible accessibilityLabel={t.problem.statusA11y(t.status[problem.status])}>
          {FLOW.map((s, i) => {
            const reached = i <= step;
            const color = reached ? STATUS[problem.status].color : colors.line;
            return (
              <View key={s} style={styles.step}>
                <View style={styles.stepTrack}>
                  <View style={[styles.stepBar, { backgroundColor: i === 0 ? 'transparent' : color }]} />
                  <View style={[styles.stepDot, { backgroundColor: reached ? color : colors.card, borderColor: color }]}>
                    {reached ? <Icon name="checkmark" size={10} color={colors.white} weight="bold" /> : null}
                  </View>
                  <View
                    style={[styles.stepBar, { backgroundColor: i === FLOW.length - 1 ? 'transparent' : i < step ? color : colors.line }]}
                  />
                </View>
                <Text
                  style={[styles.stepLabel, { color: reached ? colors.ink : colors.inkMuted }]}
                  numberOfLines={1}
                >
                  {t.status[s]}
                </Text>
              </View>
            );
          })}
        </View>

        {problem.response ? (
          <Animated.View
            entering={FadeInDown}
            style={[styles.response, problem.status === 'resolved' ? styles.responseResolved : styles.responseReview]}
          >
            <View style={styles.responseHead}>
              <Icon
                name="checkmark.shield.fill"
                size={16}
                color={problem.status === 'resolved' ? colors.resolved : colors.review}
              />
              <Text variant="bodyStrong" style={{ fontSize: 14, flex: 1 }}>
                {staffLabel(problem.responderLabel, t)}
              </Text>
              <Text variant="caption">{timeAgo(problem.updatedAt)}</Text>
            </View>
            <Text style={styles.responseText}>{problem.response}</Text>
          </Animated.View>
        ) : null}

        {canManage && problem.status !== 'resolved' ? <ManagerPanel problemId={problem.id} status={problem.status} /> : null}
        {managerElsewhere ? (
          <View style={styles.note}>
            <Icon name="lock.fill" size={14} color={colors.inkMuted} />
            <Text variant="caption" style={{ flex: 1 }}>
              {t.problem.notYourArea(hood.name)}
            </Text>
          </View>
        ) : null}

        <View style={{ gap: 12 }}>
          <Text variant="eyebrow" color={colors.inkMuted}>
            {t.problem.history}
          </Text>
          {updates === null ? (
            <ActivityIndicator color={colors.inkMuted} />
          ) : (
            updates.map((u, i) => (
              <Animated.View key={u.id} entering={FadeIn.delay(i * 60)} style={styles.event}>
                <View style={styles.eventRail}>
                  <View style={[styles.eventDot, { backgroundColor: STATUS[u.status].color }]} />
                  {i < updates.length - 1 ? <View style={styles.eventLine} /> : null}
                </View>
                <View style={{ flex: 1, gap: 2, paddingBottom: 16 }}>
                  <Text variant="bodyStrong" style={{ fontSize: 14 }}>
                    {u.status === 'open' ? t.problem.created : t.problem.markedAs(t.status[u.status])}
                  </Text>
                  <Text variant="caption">
                    {u.status === 'open' ? t.common.resident : staffLabel(u.actorLabel, t)} · {formatDayTime(u.createdAt)}
                  </Text>
                  {u.note ? <Text style={styles.eventNote}>{u.note}</Text> : null}
                </View>
              </Animated.View>
            ))
          )}
        </View>

        <Pressable
          haptic="selection"
          onPress={() => {
            useUi.getState().focusProblem(problem.id);
            router.dismissTo('/');
          }}
          style={styles.mapLink}
        >
          <Icon name="map.fill" size={15} color={colors.brand} />
          <Text style={styles.mapLinkText}>{t.problem.showOnMap}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ManagerPanel({ problemId, status }: { problemId: string; status: ProblemStatus }) {
  const t = useT();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<ProblemStatus | null>(null);
  const [error, setError] = useState<{ e?: unknown; note?: true } | null>(null);

  async function act(next: ProblemStatus) {
    setError(null);
    if (next === 'resolved' && !note.trim()) {
      setError({ note: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setBusy(next);
    try {
      const updated = await backend.updateProblemStatus(problemId, next, note.trim() || null);
      useData.getState().upsertProblem(updated);
      setNote('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError({ e });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Animated.View entering={FadeInDown} style={styles.panel}>
      <View style={styles.panelHead}>
        <Icon name="checkmark.shield.fill" size={16} color={colors.brand} />
        <Text variant="eyebrow">{t.roles.problem_manager}</Text>
      </View>
      <TextField
        label={t.problem.replyLabel}
        value={note}
        onChangeText={(t) => {
          setNote(t);
          setError(null);
        }}
        placeholder={status === 'open' ? t.problem.replyPlaceholderOpen : t.problem.replyPlaceholderReview}
        multiline
        counter={600}
        error={error ? (error.note ? t.problem.noteRequired : errorText(error.e, t, 'actionFailed')) : null}
      />
      <View style={styles.panelActions}>
        {status === 'open' ? (
          <Button
            label={t.problem.startReview}
            variant="secondary"
            icon="eye.fill"
            size="md"
            loading={busy === 'in_review'}
            disabled={!!busy}
            onPress={() => act('in_review')}
            style={{ flex: 1 }}
          />
        ) : null}
        <Button
          label={t.problem.resolve}
          variant="success"
          icon="checkmark.circle.fill"
          size="md"
          loading={busy === 'resolved'}
          disabled={!!busy}
          onPress={() => act('resolved')}
          style={{ flex: 1 }}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32 },
  content: { padding: 20, paddingTop: 28, gap: 22 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  description: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.ink },
  stepper: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 8 },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepBar: { flex: 1, height: 3, borderRadius: 2 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontFamily: fonts.bodySemi, fontSize: 13 },
  response: { borderRadius: radius.lg, padding: 16, gap: 8 },
  responseResolved: { backgroundColor: colors.resolvedSoft },
  responseReview: { backgroundColor: colors.reviewSoft },
  responseHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  responseText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink },
  panel: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 16,
    gap: 14,
    borderWidth: 1.5,
    borderColor: colors.brandSoft,
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelActions: { flexDirection: 'row', gap: 10 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.line,
  },
  event: { flexDirection: 'row', gap: 12 },
  eventRail: { alignItems: 'center', width: 12 },
  eventDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  eventLine: { flex: 1, width: 2, backgroundColor: colors.line, marginTop: 4 },
  eventNote: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft, marginTop: 4 },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', padding: 8 },
  mapLinkText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.brand },
});
