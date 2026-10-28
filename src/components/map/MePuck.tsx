import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { initials } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { colors, fonts, shadow } from '@/lib/theme';
import { Text } from '../ui/Text';

/** Kullanıcının kendi konumu. Yalnızca kendisine gösterilir. */
export function MePuck({ name }: { name: string }) {
  const tr = useT();
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.cubic) }), -1));
  }, [t]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - t.value), transform: [{ scale: 1 + t.value * 1.6 }] }));

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.ring, ring]} />
      <View style={[styles.avatar, shadow.pin]}>
        <Text style={styles.initials}>{initials(name)}</Text>
      </View>
      <View style={styles.label}>
        <Text style={styles.labelText}>{tr.common.you}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 52, height: 52, borderRadius: 26, backgroundColor: colors.neighbour },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.neighbour,
    borderWidth: 3.5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: fonts.display, fontSize: 17, color: colors.white, letterSpacing: -0.3 },
  label: {
    position: 'absolute',
    bottom: 6,
    backgroundColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  labelText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.white, letterSpacing: 0.4 },
});
