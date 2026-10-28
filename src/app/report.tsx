import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { CATEGORIES, CATEGORY_ORDER } from '@/lib/catalog';
import { timeAgo } from '@/lib/format';
import { neighbourhoodAt } from '@/lib/neighbourhoods';
import { useData, useUi } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import { AppError, type NearbyProblem, type ProblemCategory } from '@/lib/types';

const MIN_DESC = 10;
const MAX_DESC = 500;

export default function ReportScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lat: string; lng: string }>();
  const lat = Number(params.lat);
  const lng = Number(params.lng);
  const hood = neighbourhoodAt(lng, lat);

  const [category, setCategory] = useState<ProblemCategory | null>(null);
  const [description, setDescription] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nearby, setNearby] = useState<NearbyProblem[]>([]);

  useEffect(() => {
    backend.nearbyOpenProblems(lat, lng, 50).then(setNearby).catch(() => setNearby([]));
  }, [lat, lng]);

  const descError =
    tried && description.trim().length < MIN_DESC
      ? `Sorunu en az ${MIN_DESC} karakterle anlatın (${description.trim().length}/${MIN_DESC}).`
      : null;
  const catError = tried && !category ? 'Bir kategori seçin.' : null;
  const sameCategoryNearby = nearby.filter((p) => !category || p.category === category);

  async function submit() {
    setTried(true);
    setError(null);
    if (!category || description.trim().length < MIN_DESC) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setBusy(true);
    try {
      const created = await backend.createProblem({ category, description, lat, lng });
      useData.getState().upsertProblem(created);
      useUi.getState().focusProblem(created.id, true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.dismissAll();
    } catch (e) {
      setError(e instanceof AppError ? e.message : 'Bildirim gönderilemedi. Tekrar deneyin.');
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
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text variant="eyebrow">Yeni bildirim</Text>
            <Text variant="title">Ne sorun var?</Text>
          </View>
          <Pressable onPress={() => router.back()} style={styles.close} accessibilityLabel="Kapat" haptic="selection">
            <Icon name="xmark" size={14} color={colors.ink} weight="bold" />
          </Pressable>
        </View>

        <View style={styles.location}>
          <View style={styles.locationIcon}>
            <Icon name="mappin" size={18} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{hood ? `${hood.name} Mahallesi, ${hood.district}` : 'Konum'}</Text>
            <Text variant="caption" style={{ fontVariant: ['tabular-nums'] }}>
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </Text>
          </View>
          <Pressable onPress={() => router.back()} haptic="selection" hitSlop={8}>
            <Text style={styles.link}>Değiştir</Text>
          </Pressable>
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="caption" color={colors.ink} style={{ fontFamily: fonts.bodySemi }}>
            Kategori
          </Text>
          <View style={styles.grid}>
            {[CATEGORY_ORDER.slice(0, 4), CATEGORY_ORDER.slice(4)].map((row, r) => (
              <View key={r} style={styles.gridRow}>
                {row.map((c) => {
                  const active = category === c;
                  return (
                    <Pressable
                      key={c}
                      haptic="selection"
                      onPress={() => setCategory(c)}
                      style={[styles.tile, active && styles.tileActive, !!catError && styles.tileError]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={CATEGORIES[c].label}
                    >
                      <CategoryBadge category={c} size={36} inverted={active} />
                      <Text numberOfLines={2} style={[styles.tileLabel, active && { color: colors.white }]}>
                        {CATEGORIES[c].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
          {catError ? (
            <Text variant="caption" color={colors.open}>
              {catError}
            </Text>
          ) : category ? (
            <Text variant="caption">{CATEGORIES[category].hint}</Text>
          ) : null}
        </View>

        {sameCategoryNearby.length > 0 ? (
          <Animated.View entering={FadeInDown} layout={LinearTransition} style={styles.nearby}>
            <Icon name="eye.fill" size={16} color={colors.neighbour} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" style={{ fontSize: 14 }}>
                50 m içinde {sameCategoryNearby.length} açık bildirim var
              </Text>
              <Text variant="caption">
                Son: “{sameCategoryNearby[0]!.description.slice(0, 60)}
                {sameCategoryNearby[0]!.description.length > 60 ? '…' : ''}” · {timeAgo(sameCategoryNearby[0]!.createdAt)}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <TextField
          label="Açıklama"
          value={description}
          onChangeText={setDescription}
          placeholder="Ne gördün? Ne zamandır böyle? Kimi etkiliyor?"
          multiline
          counter={MAX_DESC}
          error={descError}
        />

        {error ? (
          <Animated.View entering={FadeIn} style={styles.error}>
            <Icon name="exclamationmark.triangle.fill" size={15} color={colors.open} />
            <Text variant="bodyStrong" color={colors.open} style={{ flex: 1, fontSize: 14 }}>
              {error}
            </Text>
          </Animated.View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Button label="Bildirimi gönder" icon="paperplane.fill" onPress={submit} loading={busy} />
          <Text variant="caption" align="center">
            Konumun ve adın diğer sakinlere gösterilmez.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 28, gap: 22 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  location: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  locationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.open,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.brand },
  grid: { gap: 8 },
  gridRow: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    height: 92,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    gap: 6,
  },
  tileActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  tileError: { borderColor: colors.openSoft },
  tileLabel: { fontFamily: fonts.bodyMedium, fontSize: 11.5, lineHeight: 14, color: colors.ink, textAlign: 'center' },
  nearby: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.neighbourSoft,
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
