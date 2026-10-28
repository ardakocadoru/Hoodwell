import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOutDown, SlideInDown } from 'react-native-reanimated';
import { CATEGORIES } from '@/lib/catalog';
import { timeAgo } from '@/lib/format';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { colors, fonts, radius, shadow } from '@/lib/theme';
import type { Problem } from '@/lib/types';
import { Icon } from '../ui/Icon';
import { Pressable } from '../ui/Pressable';
import { StatusPill } from '../ui/StatusPill';
import { Text } from '../ui/Text';

/** Haritada iğne seçildiğinde alttan yükselen önizleme kartı. */
export function ProblemPeek({ problem, mine }: { problem: Problem; mine: boolean }) {
  const cat = CATEGORIES[problem.category];
  return (
    <Animated.View
      key={problem.id}
      entering={SlideInDown.springify().damping(19).stiffness(180)}
      exiting={FadeOutDown.duration(160)}
    >
      <Pressable
        onPress={() => router.push(`/problem/${problem.id}`)}
        scaleTo={0.98}
        style={[styles.card, shadow.float]}
        accessibilityRole="button"
        accessibilityHint="Bildirimin ayrıntılarını açar"
      >
        <View style={styles.top}>
          <View style={styles.glyph}>
            <Text style={{ fontSize: 22 }}>{cat.glyph}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="heading">{cat.label}</Text>
            <Text variant="caption">
              {getNeighbourhood(problem.neighbourhoodId).name} · {timeAgo(problem.createdAt)}
              {mine ? ' · senin bildirimin' : ''}
            </Text>
          </View>
          <StatusPill status={problem.status} size="sm" />
        </View>
        <Text numberOfLines={2} style={styles.desc}>
          {problem.description}
        </Text>
        {problem.response ? (
          <View style={styles.response}>
            <Icon name="checkmark.shield.fill" size={14} color={colors.resolved} />
            <Text numberOfLines={1} style={styles.responseText}>
              {problem.response}
            </Text>
          </View>
        ) : null}
        <View style={styles.more}>
          <Text style={styles.moreText}>Ayrıntılar</Text>
          <Icon name="chevron.right" size={12} color={colors.brand} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.xl, padding: 16, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  glyph: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.inkSoft },
  response: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.resolvedSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  responseText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.brand },
});
