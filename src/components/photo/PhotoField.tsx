import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { askPhotoSource, pickPhoto, type PickedPhoto } from '@/lib/photo/pick';
import { deleteFile, type FinalPhoto } from '@/lib/photo/process';
import { colors, fonts, radius } from '@/lib/theme';
import { PhotoMaskEditor } from './PhotoMaskEditor';

type Props = {
  label: string;
  hint?: string;
  photos: FinalPhoto[];
  onChange: (photos: FinalPhoto[]) => void;
  max: number;
  disabled?: boolean;
  error?: string | null;
};

/**
 * Fotoğraf ekleme alanı: kamera ya da galeri → cihazda maskeleme → son kontrol → küçük resim.
 * Buradaki her fotoğraf maskelenmiş, küçültülmüş ve EXIF'i temizlenmiş dosyadır.
 */
export function PhotoField({ label, hint, photos, onChange, max, disabled, error }: Props) {
  const t = useT();
  const [source, setSource] = useState<PickedPhoto | null>(null);

  function add() {
    askPhotoSource(t, async (from) => {
      const picked = await pickPhoto(from, t).catch(() => null);
      if (picked) setSource(picked);
    });
  }

  function remove(photo: FinalPhoto) {
    deleteFile(photo.uri);
    onChange(photos.filter((p) => p.uri !== photo.uri));
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.head}>
        <Text variant="caption" color={colors.ink} style={{ fontFamily: fonts.bodySemi }}>
          {label}
        </Text>
        {hint ? <Text variant="caption">{hint}</Text> : null}
      </View>
      <View style={styles.row}>
        {photos.map((p, i) => (
          <Animated.View key={p.uri} entering={FadeIn} exiting={FadeOut} layout={LinearTransition} style={styles.thumb}>
            <Image
              source={{ uri: p.uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              accessibilityLabel={t.photo.thumbA11y(i + 1)}
            />
            <View style={styles.maskedTag}>
              <Icon name="checkmark.shield.fill" size={10} color={colors.white} />
            </View>
            {disabled ? null : (
              <Pressable
                onPress={() => remove(p)}
                style={styles.remove}
                hitSlop={8}
                haptic="selection"
                accessibilityRole="button"
                accessibilityLabel={`${t.photo.remove} ${i + 1}`}
              >
                <Icon name="xmark" size={10} color={colors.white} weight="bold" />
              </Pressable>
            )}
          </Animated.View>
        ))}
        {photos.length < max && Platform.OS === 'web' ? (
          <Text variant="caption" style={styles.webNote}>
            {t.photo.webUnavailable}
          </Text>
        ) : photos.length < max ? (
          <Pressable
            onPress={add}
            disabled={disabled}
            haptic="selection"
            style={[styles.thumb, styles.add, !!error && styles.addError, disabled && { opacity: 0.45 }]}
            accessibilityRole="button"
            accessibilityLabel={t.photo.add}
          >
            <Icon name="camera.fill" size={20} color={colors.brand} />
            <Text style={styles.addText}>{t.photo.add}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color={colors.open}>
          {error}
        </Text>
      ) : null}

      <PhotoMaskEditor
        source={source}
        onCancel={() => setSource(null)}
        onAnother={() => {
          setSource(null);
          // Modal kapanma animasyonu bitmeden yeni seçici açılırsa iOS seçiciyi göstermez.
          setTimeout(add, 450);
        }}
        onDone={(photo) => {
          setSource(null);
          onChange([...photos, photo]);
        }}
      />
    </View>
  );
}

const SIZE = 86;

const styles = StyleSheet.create({
  head: { gap: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  webNote: { flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: colors.line, color: colors.inkMuted },
  thumb: { width: SIZE, height: SIZE, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.line },
  add: {
    backgroundColor: colors.brandSoft,
    borderWidth: 1.5,
    borderColor: colors.brandSoft,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 6,
  },
  addError: { borderColor: colors.open },
  addText: { fontFamily: fonts.bodySemi, fontSize: 11.5, color: colors.brandDeep, textAlign: 'center' },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(20,20,18,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  maskedTag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.resolved,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
