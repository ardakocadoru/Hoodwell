import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OutageAreaPicker } from '@/components/map/OutageAreaPicker';
import { Button } from '@/components/ui/Button';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { OUTAGE } from '@/lib/catalog';
import { errorText, useT } from '@/lib/i18n';
import { getNeighbourhood, type NeighbourhoodId } from '@/lib/neighbourhoods';
import { areaFromPoints, type LngLat } from '@/lib/outageArea';
import { scopeOf } from '@/lib/permissions';
import { useData, useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import type { OutageType } from '@/lib/types';

// Varsayılan başlangıç "şimdi": 5 dakikaya aşağı yuvarlanır ki kayıt yayınlandığı anda aktif görünsün.
const floorTo5 = (d: Date) => {
  const r = new Date(d);
  r.setMinutes(Math.floor(r.getMinutes() / 5) * 5, 0, 0);
  return r;
};

export default function OutageEdit() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const existing = useData((s) => (id ? s.outages.find((o) => o.id === id) : undefined));
  const scope = scopeOf(profile, 'outage_manager');

  const [type, setType] = useState<OutageType>(existing?.type ?? 'water');
  const [hoodId, setHoodId] = useState<NeighbourhoodId | null>(existing?.neighbourhoodId ?? scope[0] ?? null);
  const [description, setDescription] = useState(existing?.description ?? '');
  const [startsAt, setStartsAt] = useState(() => (existing ? new Date(existing.startsAt) : floorTo5(new Date())));
  const [hasEnd, setHasEnd] = useState(existing ? !!existing.endsAt : true);
  const [endsAt, setEndsAt] = useState(() =>
    existing?.endsAt ? new Date(existing.endsAt) : new Date(floorTo5(new Date()).getTime() + 4 * 3_600_000),
  );
  // null: mahallenin tamamı. Mevcut kayıtta çizilmiş alan varsa köşeleri (kapanış noktası hariç) yüklenir.
  const [areaPoints, setAreaPoints] = useState<LngLat[] | null>(() =>
    existing?.area ? existing.area.coordinates[0]![0]!.slice(0, -1) : null,
  );
  const areaSupported = backend.features.outageArea;
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (scope.length === 0) {
    return (
      <View style={styles.denied}>
        <Icon name="lock.fill" size={28} color={colors.inkMuted} />
        <Text variant="heading" align="center">
          {t.outageScreen.noPermission}
        </Text>
        <Text variant="caption" align="center">
          {t.outageScreen.noPermissionHint}
        </Text>
      </View>
    );
  }

  const descError = tried && description.trim().length < 5 ? t.outageScreen.descError : null;
  const endError = tried && hasEnd && endsAt <= startsAt ? t.outageScreen.endError : null;
  const areaInvalid = areaPoints !== null && areaPoints.length < 3;
  const areaError = tried && areaInvalid ? t.outageScreen.areaNeedPoints : null;

  async function save() {
    setTried(true);
    setError(null);
    if (!hoodId || description.trim().length < 5 || (hasEnd && endsAt <= startsAt) || (areaSupported && areaInvalid)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setBusy(true);
    const input = {
      type,
      neighbourhoodId: hoodId,
      description,
      startsAt: startsAt.toISOString(),
      endsAt: hasEnd ? endsAt.toISOString() : null,
      // Sunucuda alan sütunu yoksa hiç gönderilmez (sözleşme bölüm 9 uygulanana kadar).
      ...(areaSupported ? { area: areaPoints ? areaFromPoints(areaPoints) : null } : {}),
    };
    try {
      if (existing) await backend.updateOutage(existing.id, input);
      else await backend.createOutage(input);
      await useData.getState().refreshOutages();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      setError(e);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: 6 }}>
          <Text variant="eyebrow">{t.roles.outage_manager}</Text>
          <Text variant="title">{existing ? t.outageScreen.titleEdit : t.outageScreen.titleNew}</Text>
        </View>

        <View style={styles.segment}>
          {(['water', 'power'] as const).map((kind) => {
            const active = type === kind;
            return (
              <Pressable
                key={kind}
                haptic="selection"
                onPress={() => setType(kind)}
                style={[styles.segmentItem, active && { backgroundColor: OUTAGE[kind].color }]}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <Icon name={OUTAGE[kind].sf} size={16} color={active ? colors.white : OUTAGE[kind].color} />
                <Text style={[styles.segmentText, active && { color: colors.white }]}>
                  {t.outageShort[kind]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="caption" color={colors.ink} style={{ fontFamily: fonts.bodySemi }}>
            {t.outageScreen.affected}
          </Text>
          <View style={styles.chips}>
            {scope.map((n) => {
              const active = hoodId === n;
              return (
                <Pressable
                  key={n}
                  haptic="selection"
                  onPress={() => {
                    if (n !== hoodId) setAreaPoints(null);
                    setHoodId(n);
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && { color: colors.white }]}>{getNeighbourhood(n).name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="caption">{t.outageScreen.affectedHint}</Text>
        </View>

        {areaSupported && hoodId ? (
          <OutageAreaPicker
            neighbourhoodId={hoodId}
            type={type}
            points={areaPoints}
            onChange={setAreaPoints}
            error={areaError}
          />
        ) : null}

        <TextField
          label={t.common.description}
          value={description}
          onChangeText={setDescription}
          placeholder={t.outageScreen.placeholder}
          multiline
          counter={500}
          error={descError}
        />

        <View style={{ gap: 10 }}>
          <DateTimeField label={t.outageScreen.starts} value={startsAt} onChange={setStartsAt} />
          <View style={styles.toggle}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{t.outageScreen.endKnown}</Text>
              <Text variant="caption">{t.outageScreen.endKnownHint}</Text>
            </View>
            <Switch
              value={hasEnd}
              onValueChange={(v) => {
                Haptics.selectionAsync();
                setHasEnd(v);
              }}
              trackColor={{ true: colors.brand, false: colors.line }}
            />
          </View>
          {hasEnd ? (
            <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOut.duration(120)} style={{ gap: 6 }}>
              <DateTimeField label={t.outageScreen.estimatedEnd} value={endsAt} onChange={setEndsAt} minimumDate={startsAt} />
              {endError ? (
                <Text variant="caption" color={colors.open}>
                  {endError}
                </Text>
              ) : null}
            </Animated.View>
          ) : null}
        </View>

        {error ? (
          <Animated.View entering={FadeIn} style={styles.error}>
            <Icon name="exclamationmark.triangle.fill" size={15} color={colors.open} />
            <Text variant="bodyStrong" color={colors.open} style={{ flex: 1, fontSize: 14 }}>
              {errorText(error, t, 'saveFailed')}
            </Text>
          </Animated.View>
        ) : null}

        <Button label={existing ? t.outageScreen.save : t.outageScreen.publish} variant="ink" onPress={save} loading={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 28, gap: 22 },
  denied: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  segmentItem: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  segmentText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.openSoft,
    borderRadius: radius.sm,
    padding: 12,
  },
});
