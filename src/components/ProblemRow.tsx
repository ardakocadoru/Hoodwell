import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { CATEGORIES } from '@/lib/catalog';
import { timeAgo } from '@/lib/format';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { colors, fonts, radius } from '@/lib/theme';
import type { Problem } from '@/lib/types';
import { Icon } from './ui/Icon';
import { Pressable } from './ui/Pressable';
import { StatusPill } from './ui/StatusPill';
import { Text } from './ui/Text';

export function ProblemRow({ problem, mine }: { problem: Problem; mine?: boolean }) {
  const cat = CATEGORIES[problem.category];
  return (
    <Pressable onPress={() => router.push(`/problem/${problem.id}`)} scaleTo={0.98} style={styles.card}>
      <View style={styles.glyph}>
        <Text style={{ fontSize: 20 }}>{cat.glyph}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.row}>
          <Text variant="heading" style={{ fontSize: 15.5, flexShrink: 1 }} numberOfLines={1}>
            {cat.label}
          </Text>
          <StatusPill status={problem.status} size="sm" />
        </View>
        <Text numberOfLines={2} style={styles.desc}>
          {problem.description}
        </Text>
        <Text variant="caption">
          {getNeighbourhood(problem.neighbourhoodId).name} · {timeAgo(problem.createdAt)}
          {mine ? ' · senin' : ''}
        </Text>
      </View>
      <Icon name="chevron.right" size={13} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  glyph: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  desc: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.inkSoft },
});
