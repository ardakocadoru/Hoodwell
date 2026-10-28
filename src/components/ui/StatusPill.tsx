import { StyleSheet, View } from 'react-native';
import { STATUS } from '@/lib/catalog';
import { useT } from '@/lib/i18n';
import { fonts } from '@/lib/theme';
import type { ProblemStatus } from '@/lib/types';
import { Text } from './Text';

export function StatusPill({ status, size = 'md' }: { status: ProblemStatus; size?: 'sm' | 'md' }) {
  const t = useT();
  const s = STATUS[status];
  return (
    <View style={[styles.pill, size === 'sm' && styles.sm, { backgroundColor: s.soft }]}>
      <View style={[styles.dot, { backgroundColor: s.color }]} />
      <Text style={[styles.label, size === 'sm' && styles.labelSm, { color: s.color }]}>{t.status[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 13,
    alignSelf: 'flex-start',
  },
  sm: { height: 22, paddingHorizontal: 8, gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontFamily: fonts.bodySemi, fontSize: 13 },
  labelSm: { fontSize: 12 },
});
