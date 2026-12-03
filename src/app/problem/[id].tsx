import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhotoField } from '@/components/photo/PhotoField';
import { PhotoViewer } from '@/components/photo/PhotoViewer';
import { ProblemPhotos } from '@/components/photo/ProblemPhotos';
import { ReportersBadge } from '@/components/ReportersBadge';
import { Button } from '@/components/ui/Button';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { StatusPill } from '@/components/ui/StatusPill';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { STATUS } from '@/lib/catalog';
import { reporterCount } from '@/lib/duplicates';
import { formatDayTime, timeAgo } from '@/lib/format';
import { errorText, staffLabel, useT } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { canManageProblem, canReviewProblem, hasRole } from '@/lib/permissions';
import { deleteFile, type FinalPhoto } from '@/lib/photo/process';
import { submitProblemStatus, useProblemSync } from '@/lib/problem-sync';
import { useData, useSession, useUi } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import { AppError, type ProblemStatus, type ProblemUpdate, type Resolution } from '@/lib/types';

const FLOW: ProblemStatus[] = ['open', 'in_review', 'resolved'];

export default function ProblemDetail() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const problem = useData((s) => s.problems.find((p) => p.id === id));
  const loaded = useData((s) => s.problemsLoaded);
  // Aynı sorun için gruplanmış bildirim sayısı (TR-02).
  const reporters = useData((s) => (id ? reporterCount(s.problems, id) : 1));
  const allResolutions = useData((s) => s.resolutions);
  const [updates, setUpdates] = useState<ProblemUpdate[] | null>(null);
  // En yeni gönderim önce gelir.
  const resolutions = useMemo(() => allResolutions.filter((r) => r.problemId === id), [allResolutions, id]);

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
  const canReview = canReviewProblem(profile, problem.neighbourhoodId);
  const managerElsewhere = !canManage && !canReview && (hasRole(profile, 'problem_manager') || hasRole(profile, 'problem_reviewer'));
  const step = FLOW.indexOf(problem.status);
  const pending = resolutions.find((r) => r.status === 'pending') ?? null;
  const lastRejected = !pending && resolutions[0]?.status === 'rejected' ? resolutions[0] : null;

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
        {reporters > 1 ? <ReportersBadge count={reporters} /> : null}
        {canManage && problem.duplicateOf ? <SplitLink problemId={problem.id} /> : null}

        <ProblemPhotos problemId={problem.id} canAdd={mine && problem.status === 'open'} refreshKey={problem.updatedAt} />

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
            {problem.resolutionPhotoPath ? <ResolutionPhoto path={problem.resolutionPhotoPath} /> : null}
          </Animated.View>
        ) : null}

        {pending && (canManage || canReview) ? <PendingPanel resolution={pending} canReview={canReview} /> : null}
        {canManage && problem.status !== 'resolved' && !pending ? (
          <ManagerPanel problemId={problem.id} status={problem.status} rejected={lastRejected} />
        ) : null}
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
                    {i === 0 ? t.problem.created : u.status === 'open' ? t.problem.reopened : t.problem.markedAs(t.status[u.status])}
                  </Text>
                  <Text variant="caption">
                    {i === 0 ? t.common.resident : staffLabel(u.actorLabel, t)} · {formatDayTime(u.createdAt)}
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

        {mine && problem.status === 'open' ? <CancelLink problemId={problem.id} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type Field = 'note' | 'reason';

function ManagerPanel({
  problemId,
  status,
  rejected,
}: {
  problemId: string;
  status: Exclude<ProblemStatus, 'resolved'>;
  rejected: Resolution | null;
}) {
  const t = useT();
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  // Çözüm fotoğrafı cihazda maskelenmiş dosyadır; yoksa gerekçe zorunlu (bölüm 2.1).
  const [photo, setPhoto] = useState<FinalPhoto[]>([]);
  const [busy, setBusy] = useState<'open' | 'in_review' | 'submit' | null>(null);
  const [error, setError] = useState<{ e?: unknown; field?: Field } | null>(null);
  const queued = useProblemSync((state) => state.entries.some(
    (entry) => !entry.error && entry.change.kind === 'status' && entry.change.problemId === problemId,
  ));

  function warn(field: Field) {
    setError({ field });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  }

  async function run(kind: NonNullable<typeof busy>, task: () => Promise<void>) {
    setError(null);
    setBusy(kind);
    try {
      await task();
      setNote('');
      setReason('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError({ e });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(null);
    }
  }

  const move = (next: 'open' | 'in_review') =>
    run(next, async () => {
      const submission = await submitProblemStatus(problemId, next, note.trim() || null);
      if (submission.state === 'rejected') throw new AppError(submission.error);
      if (submission.state === 'queued') Alert.alert(t.offline.saved);
    });

  function submit() {
    if (note.trim().length < 5) return warn('note');
    const attached = photo[0] ?? null;
    if (!attached && reason.trim().length < 5) return warn('reason');
    run('submit', async () => {
      const resolution = await backend.submitResolution({
        problemId,
        note: note.trim(),
        photo: attached ? { uri: attached.uri } : null,
        noPhotoReason: attached ? null : reason.trim(),
      });
      if (attached) deleteFile(attached.uri);
      setPhoto([]);
      useData.getState().upsertResolution(resolution);
      await useData.getState().refreshProblems();
    });
  }

  const serverError = error?.e ? errorText(error.e, t, 'actionFailed') : null;

  return (
    <Animated.View entering={FadeInDown} style={styles.panel}>
      <View style={styles.panelHead}>
        <Icon name="checkmark.shield.fill" size={16} color={colors.brand} />
        <Text variant="eyebrow">{t.roles.problem_manager}</Text>
      </View>
      {rejected ? (
        <View style={styles.rejected}>
          <View style={styles.panelHead}>
            <Icon name="xmark.circle.fill" size={15} color={colors.open} />
            <Text variant="bodyStrong" style={{ fontSize: 14, flex: 1 }}>
              {t.problem.rejectedTitle}
            </Text>
          </View>
          <Text style={styles.rejectedText}>{rejected.reviewNote}</Text>
          <Text variant="caption">
            {staffLabel(rejected.reviewerLabel, t)} · {rejected.reviewedAt ? timeAgo(rejected.reviewedAt) : ''}
          </Text>
        </View>
      ) : null}
      <TextField
        label={t.problem.replyLabel}
        value={note}
        onChangeText={(v) => {
          setNote(v);
          setError(null);
        }}
        placeholder={status === 'open' ? t.problem.replyPlaceholderOpen : t.problem.replyPlaceholderReview}
        multiline
        counter={600}
        error={error?.field === 'note' ? t.problem.noteRequired : null}
      />
      <PhotoField
        label={t.problem.resolutionPhotoLabel}
        hint={t.problem.resolutionPhotoHint}
        photos={photo}
        onChange={(p) => {
          setPhoto(p);
          setError(null);
        }}
        max={1}
        disabled={!!busy}
      />
      {photo.length === 0 ? (
        <TextField
          label={t.problem.noPhotoReasonLabel}
          value={reason}
          onChangeText={(v) => {
            setReason(v);
            setError(null);
          }}
          placeholder={t.problem.noPhotoReasonPlaceholder}
          hint={t.problem.noPhotoReasonHint}
          multiline
          counter={300}
          error={error?.field === 'reason' ? t.problem.reasonRequired : null}
        />
      ) : null}
      {serverError ? (
        <Text variant="caption" color={colors.open}>
          {serverError}
        </Text>
      ) : null}
      {queued ? <Text variant="caption">{t.offline.statusPending}</Text> : null}
      <View style={styles.panelActions}>
        <Button
          label={status === 'open' ? t.problem.startReview : t.problem.backToOpen}
          variant="secondary"
          icon={status === 'open' ? 'eye.fill' : 'arrow.counterclockwise'}
          size="md"
          loading={busy === 'open' || busy === 'in_review'}
          disabled={!!busy || queued}
          onPress={() => move(status === 'open' ? 'in_review' : 'open')}
          style={{ flex: 1 }}
        />
        <Button
          label={t.problem.submitForApproval}
          variant="success"
          icon="paperplane.fill"
          size="md"
          loading={busy === 'submit'}
          disabled={!!busy || queued}
          onPress={submit}
          style={{ flex: 1 }}
        />
      </View>
    </Animated.View>
  );
}

function PendingPanel({ resolution, canReview }: { resolution: Resolution; canReview: boolean }) {
  const t = useT();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<{ e?: unknown; reason?: true } | null>(null);
  const canDecide = canReview && !resolution.submittedByMe;

  async function decide(approve: boolean) {
    setError(null);
    if (!approve && note.trim().length < 5) {
      setError({ reason: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setBusy(approve ? 'approve' : 'reject');
    try {
      const reviewed = await backend.reviewResolution(resolution.id, approve, note.trim() || null);
      useData.getState().upsertResolution(reviewed);
      if (approve) await useData.getState().refreshProblems();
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
    <Animated.View entering={FadeInDown} style={[styles.panel, styles.pendingPanel]}>
      <View style={styles.panelHead}>
        <Icon name="hourglass" size={16} color={colors.review} />
        <Text variant="eyebrow" color={colors.review}>
          {t.problem.pendingTitle}
        </Text>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.responseText}>{resolution.note}</Text>
        {resolution.photoPath ? (
          <ResolutionPhoto path={resolution.photoPath} />
        ) : resolution.noPhotoReason ? (
          <Text variant="caption" color={colors.inkSoft}>
            {t.problem.noPhoto(resolution.noPhotoReason)}
          </Text>
        ) : null}
        <Text variant="caption">
          {staffLabel(resolution.submitterLabel, t)} · {timeAgo(resolution.createdAt)}
        </Text>
      </View>
      <Text variant="caption">{t.problem.pendingHint}</Text>
      {canDecide ? (
        <>
          <TextField
            label={t.problem.reviewNoteLabel}
            value={note}
            onChangeText={(v) => {
              setNote(v);
              setError(null);
            }}
            placeholder={t.problem.reviewNotePlaceholder}
            multiline
            counter={600}
            error={error ? (error.reason ? t.errors.rejectReasonRequired : errorText(error.e, t, 'actionFailed')) : null}
          />
          <View style={styles.panelActions}>
            <Button
              label={t.problem.reject}
              variant="secondary"
              icon="xmark"
              size="md"
              loading={busy === 'reject'}
              disabled={!!busy}
              onPress={() => decide(false)}
              style={{ flex: 1 }}
            />
            <Button
              label={t.problem.approve}
              variant="success"
              icon="checkmark.circle.fill"
              size="md"
              loading={busy === 'approve'}
              disabled={!!busy}
              onPress={() => decide(true)}
              style={{ flex: 1.3 }}
            />
          </View>
        </>
      ) : canReview ? (
        <View style={styles.note}>
          <Icon name="lock.fill" size={14} color={colors.inkMuted} />
          <Text variant="caption" style={{ flex: 1 }}>
            {t.problem.ownSubmission}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Fotoğraf bağlantısı süreli imzalıdır; ekranda her açılışta yeniden alınır. */
function ResolutionPhoto({ path }: { path: string }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    backend
      .resolutionPhotoUrl(path)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
    };
  }, [path]);

  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => url && setOpen(true)}
        disabled={!url}
        scaleTo={0.98}
        style={styles.photo}
        accessibilityRole="imagebutton"
        accessibilityLabel={t.problem.resolutionPhoto}
      >
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
      </Pressable>
      <PhotoViewer urls={url ? [url] : []} index={open ? 0 : null} onClose={() => setOpen(false)} />
    </>
  );
}

/** Yanlışlıkla gruplanan kaydı ayırır (RSK-04). Yalnızca grubun üyesinde, problem yöneticisine görünür. */
function SplitLink({ problemId }: { problemId: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  function confirm() {
    Alert.alert(t.problem.splitTitle, t.problem.splitBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.problem.splitConfirm,
        onPress: async () => {
          setBusy(true);
          try {
            useData.getState().upsertProblem(await backend.splitDuplicate(problemId));
            await useData.getState().refreshProblems();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (e) {
            Alert.alert(errorText(e, t, 'actionFailed'));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <Pressable haptic="selection" onPress={confirm} disabled={busy} style={styles.splitLink}>
      {busy ? (
        <ActivityIndicator color={colors.inkMuted} />
      ) : (
        <>
          <Icon name="arrow.counterclockwise" size={13} color={colors.brand} />
          <Text style={styles.splitText}>{t.problem.split}</Text>
        </>
      )}
    </Pressable>
  );
}

function CancelLink({ problemId }: { problemId: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  function confirm() {
    Alert.alert(t.problem.cancelTitle, t.problem.cancelBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.problem.cancelConfirm,
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await backend.cancelProblem(problemId);
            useData.getState().removeProblem(problemId);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            router.back();
          } catch (e) {
            setBusy(false);
            Alert.alert(errorText(e, t, 'actionFailed'));
          }
        },
      },
    ]);
  }

  return (
    <Pressable haptic="selection" onPress={confirm} disabled={busy} style={styles.cancelLink}>
      {busy ? <ActivityIndicator color={colors.inkMuted} /> : <Text style={styles.cancelText}>{t.problem.cancel}</Text>}
    </Pressable>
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
  pendingPanel: { borderColor: colors.reviewSoft, backgroundColor: colors.card },
  rejected: { backgroundColor: colors.openSoft, borderRadius: radius.md, padding: 12, gap: 6 },
  rejectedText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink },
  photo: {
    height: 180,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.line,
    marginTop: 4,
  },
  splitLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 },
  splitText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.brand },
  cancelLink: { alignSelf: 'center', padding: 8, minHeight: 36, justifyContent: 'center' },
  cancelText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.inkMuted },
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
