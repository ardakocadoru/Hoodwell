import { Canvas, Image as SkiaImage, type SkImage } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  PixelRatio,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutRectangle,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { errorText, useT } from '@/lib/i18n';
import type { PickedPhoto } from '@/lib/photo/pick';
import {
  composeMasked,
  discardDraft,
  finalizePhoto,
  loadSkImage,
  preparePhoto,
  releaseSource,
  type FinalPhoto,
  type PhotoDraft,
} from '@/lib/photo/process';
import { countByKind, manualRegion, type MaskRegion } from '@/lib/photo/regions';
import { AppError } from '@/lib/types';
import { colors, fonts, radius } from '@/lib/theme';

type Props = {
  /** Seçilen fotoğraf; null iken ekran kapalıdır. */
  source: PickedPhoto | null;
  onDone: (photo: FinalPhoto) => void;
  onCancel: () => void;
  /** Kullanıcı başka bir fotoğraf seçmek istedi (F-05). */
  onAnother: () => void;
};

type Phase = { kind: 'processing' } | { kind: 'review' } | { kind: 'failed'; error: unknown } | { kind: 'saving' };

/**
 * Fotoğrafın yüklenmeden önceki son kontrolü (HW-PM-003 F-03, F-04, F-05).
 * Ekranda her zaman maskelenmiş görüntü gösterilir; bu görüntü yüklenecek dosyayla aynı fonksiyonla çizilir.
 */
export function PhotoMaskEditor({ source, onDone, onCancel, onAnother }: Props) {
  const [attempt, setAttempt] = useState(0);
  // Ekran hangi yoldan kapanırsa kapansın (üst ekranın kapanması dahil) seçicinin kopyası silinir.
  // Yeniden denemede kaynak aynı kaldığı için silinmez.
  useEffect(() => () => releaseSource(source?.uri), [source]);
  return (
    <Modal
      visible={!!source}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={() => {
        releaseSource(source?.uri);
        onCancel();
      }}
    >
      {/* Her fotoğraf ve her yeniden deneme temiz bir durumla başlar. */}
      {source ? (
        <EditorBody
          key={`${source.uri}#${attempt}`}
          source={source}
          onDone={onDone}
          onCancel={onCancel}
          onAnother={onAnother}
          onRetry={() => setAttempt((a) => a + 1)}
        />
      ) : null}
    </Modal>
  );
}

function EditorBody({
  source,
  onDone,
  onCancel,
  onAnother,
  onRetry,
}: Omit<Props, 'source'> & { source: PickedPhoto; onRetry: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>({ kind: 'processing' });
  const [draft, setDraft] = useState<PhotoDraft | null>(null);
  const [image, setImage] = useState<SkImage | null>(null);
  const [manual, setManual] = useState<MaskRegion[]>([]);
  const draftRef = useRef<PhotoDraft | null>(null);

  // Ekran hangi yoldan kapanırsa kapansın maskelenmemiş ara dosya silinir.
  useEffect(
    () => () => {
      discardDraft(draftRef.current);
      draftRef.current = null;
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const d = await preparePhoto(source);
        if (!alive) return discardDraft(d);
        const img = await loadSkImage(d.workingUri);
        if (!alive) return discardDraft(d);
        draftRef.current = d;
        setDraft(d);
        setImage(img);
        setPhase({ kind: 'review' });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (error) {
        if (!alive) return;
        setPhase({ kind: 'failed', error });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    })();
    return () => {
      alive = false;
    };
  }, [source]);

  // Vazgeçilirken maskelenmemiş ara dosya ve seçicinin kopyası silinir.
  function cleanup() {
    discardDraft(draftRef.current);
    draftRef.current = null;
    releaseSource(source.uri);
  }

  async function confirm() {
    if (!draft) return;
    setPhase({ kind: 'saving' });
    try {
      const photo = await finalizePhoto(draft, manual);
      draftRef.current = null;
      releaseSource(source.uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone(photo);
    } catch (error) {
      setPhase({ kind: 'failed', error });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  }

  const regions = useMemo(() => [...(draft?.autoRegions ?? []), ...manual], [draft, manual]);
  const counts = countByKind(regions);
  const autoTotal = counts.face + counts.plate + counts.number;

  return (
    <>
      <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.bar}>
          <Pressable
            onPress={() => {
              cleanup();
              onCancel();
            }}
            style={styles.round}
            accessibilityRole="button"
            accessibilityLabel={t.common.close}
            haptic="selection"
          >
            <Icon name="xmark" size={14} color={colors.white} weight="bold" />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.barTitle}>{phase.kind === 'processing' ? t.photo.processing : phase.kind === 'failed' ? '' : t.photo.reviewTitle}</Text>
          </View>
          <Pressable
            onPress={() => setManual((m) => m.slice(0, -1))}
            disabled={manual.length === 0 || phase.kind !== 'review'}
            style={[styles.round, manual.length === 0 && { opacity: 0.35 }]}
            accessibilityRole="button"
            accessibilityLabel={t.photo.undo}
            accessibilityState={{ disabled: manual.length === 0 }}
            haptic="selection"
          >
            <Icon name="arrow.uturn.backward" size={15} color={colors.white} />
          </Pressable>
        </View>

        {phase.kind === 'processing' ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.white} size="large" />
            <Text variant="heading" color={colors.white} align="center">
              {t.photo.processing}
            </Text>
            <Text variant="caption" align="center" style={styles.dimText}>
              {t.photo.processingHint}
            </Text>
          </View>
        ) : phase.kind === 'failed' ? (
          <Animated.View entering={FadeIn} style={styles.center}>
            <View style={styles.failIcon}>
              <Icon name="exclamationmark.triangle.fill" size={26} color={colors.open} />
            </View>
            <Text variant="heading" color={colors.white} align="center">
              {t.photo.failedTitle}
            </Text>
            <Text variant="caption" align="center" style={styles.dimText}>
              {phase.error instanceof AppError && phase.error.key !== 'photoProcessFailed'
                ? `${errorText(phase.error, t)} ${t.photo.failedHint}`
                : t.photo.failedHint}
            </Text>
            <View style={styles.actions}>
              <Button
                label={t.photo.another}
                variant="secondary"
                icon="photo.on.rectangle"
                size="md"
                onPress={() => {
                  cleanup();
                  onAnother();
                }}
                style={{ flex: 1 }}
              />
              <Button
                label={t.photo.retry}
                icon="arrow.counterclockwise"
                size="md"
                onPress={() => {
                  discardDraft(draftRef.current);
                  draftRef.current = null;
                  onRetry();
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Animated.View>
        ) : image && draft ? (
          <>
            <MaskCanvas
              image={image}
              regions={regions}
              disabled={phase.kind === 'saving'}
              onDraw={(r) => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setManual((m) => [...m, r]);
              }}
              a11yLabel={t.photo.previewA11y}
            />
            <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.sheet}>
              <View style={styles.row}>
                <Icon name={autoTotal ? 'checkmark.shield.fill' : 'eye.fill'} size={16} color={autoTotal ? colors.resolved : colors.review} />
                <Text variant="bodyStrong" style={{ flex: 1, fontSize: 14 }}>
                  {autoTotal ? t.photo.found(counts.face, counts.plate, counts.number) : t.photo.noneFound}
                </Text>
              </View>
              <View style={styles.checklist}>
                <Icon name="eye.slash.fill" size={15} color={colors.inkSoft} />
                <Text variant="caption" color={colors.inkSoft} style={{ flex: 1 }}>
                  {t.photo.checklist}
                </Text>
              </View>
              <View style={styles.row}>
                <Icon name="hand.draw.fill" size={15} color={colors.brand} />
                <Text variant="caption" style={{ flex: 1 }}>
                  {manual.length ? t.photo.manualCount(manual.length) : t.photo.drawHint}
                </Text>
              </View>
              <View style={styles.actions}>
                <Button
                  label={t.photo.another}
                  variant="secondary"
                  size="md"
                  disabled={phase.kind === 'saving'}
                  onPress={() => {
                    cleanup();
                    onAnother();
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  label={t.photo.confirm}
                  icon="checkmark"
                  size="md"
                  loading={phase.kind === 'saving'}
                  onPress={confirm}
                  style={{ flex: 1.4 }}
                />
              </View>
            </Animated.View>
          </>
        ) : null}
      </View>
    </>
  );
}

/** Maskeli önizleme; üzerine parmakla dikdörtgen çizilerek yeni maske eklenir. */
function MaskCanvas({
  image,
  regions,
  disabled,
  onDraw,
  a11yLabel,
}: {
  image: SkImage;
  regions: MaskRegion[];
  disabled: boolean;
  onDraw: (r: MaskRegion) => void;
  a11yLabel: string;
}) {
  const [area, setArea] = useState<LayoutRectangle | null>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number; px: number; py: number } | null>(null);

  const aspect = image.width() / image.height();
  const frame = useMemo(() => {
    if (!area) return null;
    const width = Math.min(area.width, area.height * aspect);
    const height = width / aspect;
    return { width, height, left: (area.width - width) / 2, top: (area.height - height) / 2 };
  }, [area, aspect]);

  // Önizleme ekran çözünürlüğünde çizilir; yüklenen dosya aynı bölgelerle tam boyutta çizilir.
  const preview = useMemo(() => {
    if (!frame) return null;
    const scale = Math.min(1, (frame.width * PixelRatio.get()) / image.width());
    return composeMasked(image, regions, scale);
  }, [image, regions, frame]);

  // Parmakla dikdörtgen çizimi. Konum, dokunuşun başladığı noktaya göre sayfa koordinatlarından izlenir.
  const begin = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y, pageX, pageY } = e.nativeEvent;
    setDrag({ x0: x, y0: y, x1: x, y1: y, px: pageX, py: pageY });
  };
  const move = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    setDrag((d) => (d ? { ...d, x1: d.x0 + pageX - d.px, y1: d.y0 + pageY - d.py } : d));
  };
  const end = (e: GestureResponderEvent) => {
    const d = drag;
    setDrag(null);
    if (!d || !frame) return;
    const { pageX, pageY } = e.nativeEvent;
    const x1 = d.x0 + pageX - d.px;
    const y1 = d.y0 + pageY - d.py;
    onDraw(manualRegion(d.x0 / frame.width, d.y0 / frame.height, x1 / frame.width, y1 / frame.height));
  };

  return (
    <View style={styles.canvasArea} onLayout={(e) => setArea(e.nativeEvent.layout)}>
      {frame && preview ? (
        <View
          style={{ position: 'absolute', left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={a11yLabel}
          onStartShouldSetResponder={() => !disabled}
          onMoveShouldSetResponder={() => !disabled}
          onResponderTerminationRequest={() => false}
          onResponderGrant={begin}
          onResponderMove={move}
          onResponderRelease={end}
          onResponderTerminate={() => setDrag(null)}
        >
          <Canvas style={{ width: frame.width, height: frame.height }} pointerEvents="none">
            <SkiaImage image={preview} x={0} y={0} width={frame.width} height={frame.height} fit="fill" />
          </Canvas>
          {drag ? (
            <View
              pointerEvents="none"
              style={[
                styles.drag,
                {
                  left: Math.min(drag.x0, drag.x1),
                  top: Math.min(drag.y0, drag.y1),
                  width: Math.abs(drag.x1 - drag.x0),
                  height: Math.abs(drag.y1 - drag.y0),
                },
              ]}
            />
          ) : null}
        </View>
      ) : (
        <ActivityIndicator color={colors.white} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.night, paddingHorizontal: 14, gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barTitle: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.white },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  dimText: { color: 'rgba(255,255,255,0.7)' },
  failIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.openSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasArea: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, overflow: 'hidden' },
  drag: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.brand,
    borderStyle: 'dashed',
    backgroundColor: 'rgba(238,90,36,0.18)',
    borderRadius: 6,
  },
  sheet: { backgroundColor: colors.card, borderRadius: radius.xl, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checklist: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.reviewSoft,
  },
  actions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
});
