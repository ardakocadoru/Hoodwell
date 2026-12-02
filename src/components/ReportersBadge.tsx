import { StyleSheet, View } from 'react-native';
import { useT } from '@/lib/i18n';
import { colors, fonts, radius } from '@/lib/theme';
import { Icon } from './ui/Icon';
import { Text } from './ui/Text';

/** "X kişi bildirdi": mükerrer olarak gruplanan bildirim sayısı. Kimlerin bildirdiği gösterilmez. */
export function ReportersBadge({ count }: { count: number }) {
  const t = useT();
  return (
    <View style={styles.badge} accessible accessibilityLabel={t.map.reportersA11y(count)}>
      <Icon name="person.3.fill" size={13} color={colors.neighbour} />
      <Text style={styles.text}>{t.map.reporters(count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.neighbourSoft,
  },
  text: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.neighbour },
});
