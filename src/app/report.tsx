import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhotoField } from '@/components/photo/PhotoField';
import { Button } from '@/components/ui/Button';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { CATEGORY_ORDER } from '@/lib/catalog';
import { timeAgo } from '@/lib/format';
import { errorText, useT } from '@/lib/i18n';
import { neighbourhoodAt } from '@/lib/neighbourhoods';
import { deleteFile, purgeWorkingFiles, type FinalPhoto } from '@/lib/photo/process';
import { PHOTO_RULES } from '@/lib/photos';
import { useData, useUi } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import type { NearbyProblem, ProblemCategory } from '@/lib/types';

const MIN_DESC = 10;
const MAX_DESC = 500;

export default function ReportScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lat: string; lng: string }>();
  const lat = Number(params.lat);
  const lng = Number(params.lng);
  const hood = neighbourhoodAt(lng, lat);

  const [category, setCategory] = useState<ProblemCategory | null>(null);
  const [description, setDescription] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [nearby, setNearby] = useState<NearbyProblem[]>([]);
  // Fotoğraf isteğe bağlıdır (F-06). Buradakiler cihazda maskelenmiş ve küçültülmüş dosyalardır.
  const [photos, setPhotos] = useState<FinalPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Form kapanırken gönderilmemiş fotoğraflar ve yarım kalan işleme dosyaları silinir.
  useEffect(
    () => () => {
      photosRef.current.forEach((p) => deleteFile(p.uri));
      purgeWorkingFiles();
    },
    [],
  );

  useEffect(() => {
    backend.nearbyOpenProblems(lat, lng, 50).then(setNearby).catch(() => setNearby([]));
  }, [lat, lng]);

  const descError =
    tried && description.trim().length < MIN_DESC
      ? t.report.descTooShort(MIN_DESC, description.trim().length)
      : null;
  const catError = tried && !category ? t.report.pickCategory : null;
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
      // Bildirim oluştuktan sonra fotoğraflar tek tek yüklenir; biri başarısız olursa bildirim yine de kalır.
      let photoFailed = false;
      if (photos.length) setUploading(true);
      for (const photo of photos) {
        try {
          await backend.addProblemPhoto(created.id, { uri: photo.uri });
          deleteFile(photo.uri);
        } catch {
          photoFailed = true;
        }
      }
      setPhotos([]);
      useUi.getState().focusProblem(created.id, true);
      Haptics.notificationAsync(
        photoFailed ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success,
      );
      router.dismissAll();
      if (photoFailed) Alert.alert(t.photo.partialFail);
    } catch (e) {
      setError(e);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
      setUploading(false);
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
            <Text variant="eyebrow">{t.report.eyebrow}</Text>
            <Text variant="title">{t.report.title}</Text>
          </View>
          <Pressable onPress={() => router.back()} style={styles.close} accessibilityLabel={t.common.close} haptic="selection">
            <Icon name="xmark" size={14} color={colors.ink} weight="bold" />
          </Pressable>
        </View>

        <View style={styles.location}>
          <View style={styles.locationIcon}>
            <Icon name="mappin" size={18} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{hood ? t.hood.withDistrict(hood.name, hood.district) : t.common.location}</Text>
            <Text variant="caption" style={{ fontVariant: ['tabular-nums'] }}>
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </Text>
          </View>
          <Pressable onPress={() => router.back()} haptic="selection" hitSlop={8}>
            <Text style={styles.link}>{t.common.change}</Text>
          </Pressable>
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="caption" color={colors.ink} style={{ fontFamily: fonts.bodySemi }}>
            {t.report.category}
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
                      accessibilityLabel={t.categories[c].label}
                    >
                      <CategoryBadge category={c} size={36} inverted={active} />
                      <Text numberOfLines={2} style={[styles.tileLabel, active && { color: colors.white }]}>
                        {t.categories[c].label}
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
            <Text variant="caption">{t.categories[category].hint}</Text>
          ) : null}
        </View>

        {sameCategoryNearby.length > 0 ? (
          <Animated.View entering={FadeInDown} layout={LinearTransition} style={styles.nearby}>
            <Icon name="eye.fill" size={16} color={colors.neighbour} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" style={{ fontSize: 14 }}>
                {t.report.nearbyCount(sameCategoryNearby.length)}
              </Text>
              <Text variant="caption">
                {t.report.nearbyLatest}: “{sameCategoryNearby[0]!.description.slice(0, 60)}
                {sameCategoryNearby[0]!.description.length > 60 ? '…' : ''}” · {timeAgo(sameCategoryNearby[0]!.createdAt)}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <TextField
          label={t.common.description}
          value={description}
          onChangeText={setDescription}
          placeholder={t.report.placeholder}
          multiline
          counter={MAX_DESC}
          error={descError}
        />

        <PhotoField
          label={t.photo.add}
          hint={t.photo.optional}
          photos={photos}
          onChange={setPhotos}
          max={PHOTO_RULES.maxPerProblem}
          disabled={busy}
        />

        {error ? (
          <Animated.View entering={FadeIn} style={styles.error}>
            <Icon name="exclamationmark.triangle.fill" size={15} color={colors.open} />
            <Text variant="bodyStrong" color={colors.open} style={{ flex: 1, fontSize: 14 }}>
              {errorText(error, t, 'reportFailed')}
            </Text>
          </Animated.View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Button label={t.report.submit} icon="paperplane.fill" onPress={submit} loading={busy} />
          <Text variant="caption" align="center">
            {uploading ? t.photo.uploading : t.report.privacy}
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
