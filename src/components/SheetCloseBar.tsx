// Telefonda detay ekranları aşağı kaydırılarak kapanır. Tarayıcıda (ve sayfadaki telefon çerçevesinde)
// bu hareket ve geri tuşu olmadığı için web sürümü bu ekranların üstüne bir kapatma çubuğu koyar.
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { useT } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export function SheetCloseBar() {
  const t = useT();
  return (
    <View style={styles.bar}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={styles.close}
        accessibilityRole="button"
        accessibilityLabel={t.common.close}
        haptic="selection"
      >
        <Icon name="xmark" size={14} color={colors.ink} weight="bold" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 52, paddingHorizontal: 16, alignItems: 'flex-end', justifyContent: 'flex-end', backgroundColor: colors.paper },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.line,
  },
});
