import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { backend } from '@/lib/backend';
import { errorText, useT } from '@/lib/i18n';
import { askPhotoSource, pickPhoto, type PickedPhoto } from '@/lib/photo/pick';
import { deleteFile } from '@/lib/photo/process';
import { PHOTO_RULES } from '@/lib/photos';
import { colors, fonts, radius } from '@/lib/theme';
import type { Photo } from '@/lib/types';
import { PhotoMaskEditor } from './PhotoMaskEditor';
import { PhotoViewer } from './PhotoViewer';

/**
 * Bildirimin fotoğrafları (F-07: giriş yapmış tüm kullanıcılar görür).
 * Bağlantılar 60 dk geçerli imzalı bağlantılardır; ekran her açıldığında yeniden alınır, saklanmaz.
 * Bildirimi açan kişi, kayıt Açık iken 3 fotoğrafa kadar ekleyebilir.
 */
export function ProblemPhotos({ problemId, canAdd, refreshKey }: { problemId: string; canAdd: boolean; refreshKey: string }) {
  const t = useT();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const [source, setSource] = useState<PickedPhoto | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(() => {
    let alive = true;
    backend
      .listProblemPhotos(problemId)
      .then((list) => alive && setPhotos(list))
      .catch(() => alive && setPhotos([]));
    return () => {
      alive = false;
    };
  }, [problemId]);

  useEffect(() => load(), [load, refreshKey]);

  // Tarayıcıda cihaz içi maskeleme yok; fotoğraf yalnızca telefondan eklenir.
  const addable = Platform.OS !== 'web' && canAdd && photos !== null && photos.length < PHOTO_RULES.maxPerProblem;
  if (photos === null) return null;
  if (photos.length === 0 && !addable) return null;

  function add() {
    askPhotoSource(t, async (from) => {
      const picked = await pickPhoto(from, t).catch(() => null);
      if (picked) setSource(picked);
    });
  }

  return (
    <View style={{ gap: 10 }}>
      <Text variant="eyebrow" color={colors.inkMuted}>
        {t.problem.photos}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {photos.map((p, i) => (
          <Animated.View key={p.id} entering={FadeIn.delay(i * 60)}>
            <Pressable
              onPress={() => setViewer(i)}
              scaleTo={0.97}
              style={styles.photo}
              accessibilityRole="imagebutton"
              accessibilityLabel={t.photo.viewerA11y(i + 1, photos.length)}
            >
              <Image source={{ uri: p.url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
            </Pressable>
          </Animated.View>
        ))}
        {addable ? (
          <Pressable
            onPress={add}
            disabled={uploading}
            style={[styles.photo, styles.add]}
            haptic="selection"
            accessibilityRole="button"
            accessibilityLabel={t.problem.addPhoto}
          >
            {uploading ? (
              <ActivityIndicator color={colors.brand} />
            ) : (
              <>
                <Icon name="camera.fill" size={20} color={colors.brand} />
                <Text style={styles.addText}>{t.problem.addPhoto}</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </ScrollView>

      <PhotoViewer urls={photos.map((p) => p.url)} index={viewer} onClose={() => setViewer(null)} />
      <PhotoMaskEditor
        source={source}
        onCancel={() => setSource(null)}
        onAnother={() => {
          setSource(null);
          setTimeout(add, 450);
        }}
        onDone={async (photo) => {
          setSource(null);
          setUploading(true);
          try {
            const added = await backend.addProblemPhoto(problemId, { uri: photo.uri });
            setPhotos((list) => [...(list ?? []), added]);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (e) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            Alert.alert(errorText(e, t, 'photoUploadFailed'));
          } finally {
            deleteFile(photo.uri);
            setUploading(false);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10 },
  photo: { width: 132, height: 132, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.line },
  add: {
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.brandSoft,
    borderStyle: 'dashed',
  },
  addText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.brandDeep },
});
