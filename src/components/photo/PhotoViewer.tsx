import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { colors, fonts } from '@/lib/theme';

/** Tam ekran fotoğraf görüntüleyici; yana kaydırarak gezilir. */
export function PhotoViewer({
  urls,
  index,
  onClose,
}: {
  urls: string[];
  /** Açılış fotoğrafı; null iken kapalıdır. */
  index: number | null;
  onClose: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const open = index !== null && urls.length > 0;

  return (
    <Modal visible={open} animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose} onShow={() => setPage(index ?? 0)}>
      <View style={styles.root}>
        {open ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: (index ?? 0) * width, y: 0 }}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          >
            {urls.map((url, i) => (
              <View key={url} style={{ width, height }} accessible accessibilityLabel={t.photo.viewerA11y(i + 1, urls.length)}>
                <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
              </View>
            ))}
          </ScrollView>
        ) : null}
        <View style={[styles.bar, { top: insets.top + 8 }]}>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t.common.close} haptic="selection">
            <Icon name="xmark" size={14} color={colors.white} weight="bold" />
          </Pressable>
          {urls.length > 1 ? <Text style={styles.count}>{t.map.outageCount(page + 1, urls.length)}</Text> : null}
        </View>
        <View style={[styles.tag, { bottom: insets.bottom + 18 }]}>
          <Icon name="checkmark.shield.fill" size={12} color={colors.white} />
          <Text style={styles.tagText}>{t.photo.masked}</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  bar: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white, fontVariant: ['tabular-nums'] },
  tag: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(30,158,90,0.85)',
  },
  tagText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
});
