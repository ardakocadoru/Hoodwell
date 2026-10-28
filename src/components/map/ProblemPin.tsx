import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { CATEGORIES, STATUS } from '@/lib/catalog';
import { colors, shadow } from '@/lib/theme';
import type { ProblemCategory, ProblemStatus } from '@/lib/types';
import { Icon } from '../ui/Icon';

type Props = {
  category: ProblemCategory;
  status: ProblemStatus;
  selected: boolean;
  isNew: boolean;
  mine: boolean;
  delay?: number;
};

/** Harita iğnesi: açık kayıtlar kırmızı, incelemedekiler amber, çözülenler yeşil. */
export const ProblemPin = memo(function ProblemPin({ category, status, selected, isNew, mine, delay = 0 }: Props) {
  const color = STATUS[status].color;
  const drop = useSharedValue(isNew ? -140 : 0);
  const appear = useSharedValue(0);
  const lift = useSharedValue(1);
  const pulse = useSharedValue(0);

  useEffect(() => {
    appear.value = withDelay(delay, withSpring(1, { damping: 14, stiffness: 180 }));
    if (isNew) drop.value = withDelay(delay, withSpring(0, { damping: 9, stiffness: 140, mass: 0.9 }));
  }, [appear, drop, delay, isNew]);

  useEffect(() => {
    lift.value = withSpring(selected ? 1.28 : 1, { damping: 12, stiffness: 260 });
  }, [lift, selected]);

  useEffect(() => {
    if (status !== 'open') {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withSequence(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 0 })),
      -1,
    );
  }, [pulse, status]);

  const pinStyle = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ translateY: drop.value }, { translateY: (1 - lift.value) * 18 }, { scale: appear.value * lift.value }],
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: (1 - pulse.value) * 0.55,
    transform: [{ scaleX: 1 + pulse.value * 2.2 }, { scaleY: (1 + pulse.value * 2.2) * 0.42 }],
  }));

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.pulse, { backgroundColor: color }, pulseStyle]} />
      <View style={[styles.groundDot, { backgroundColor: color }]} />
      <Animated.View style={[styles.pin, pinStyle]}>
        <View style={[styles.head, { backgroundColor: color }, shadow.pin]}>
          <View style={styles.face}>
            {status === 'resolved' ? (
              <Icon name="checkmark" size={18} color={colors.resolved} weight="bold" />
            ) : (
              <Text style={styles.glyph}>{CATEGORIES[category].glyph}</Text>
            )}
          </View>
          {mine ? <View style={styles.mineDot} /> : null}
        </View>
        <View style={[styles.tail, { borderTopColor: color }]} />
      </Animated.View>
    </View>
  );
});

const HEAD = 44;

const styles = StyleSheet.create({
  wrap: { width: 80, height: 86, alignItems: 'center', justifyContent: 'flex-end' },
  pulse: { position: 'absolute', bottom: -6, width: 22, height: 22, borderRadius: 11 },
  groundDot: { position: 'absolute', bottom: -2, width: 8, height: 4, borderRadius: 4, opacity: 0.5 },
  pin: { alignItems: 'center', marginBottom: 2 },
  head: {
    width: HEAD,
    height: HEAD,
    borderRadius: HEAD / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
  },
  face: {
    width: HEAD - 12,
    height: HEAD - 12,
    borderRadius: (HEAD - 12) / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { fontSize: 17, lineHeight: 21 },
  tail: {
    width: 0,
    height: 0,
    marginTop: -3,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  mineDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.neighbour,
    borderWidth: 2.5,
    borderColor: colors.white,
  },
});
