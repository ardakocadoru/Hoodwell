import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme';

// Giriş ekranı arka planı: gece sokak ağı ve üzerinde beliren bildirim noktaları.
const STREETS = [
  'M-20 120 C 80 140, 160 90, 260 130 S 420 180, 520 150',
  'M-20 260 C 60 240, 140 300, 240 280 S 380 220, 520 270',
  'M60 -20 C 80 80, 40 180, 90 300 S 140 480, 110 620',
  'M250 -20 C 230 90, 290 200, 260 330 S 220 520, 280 640',
  'M400 -20 C 420 120, 360 240, 400 380 S 460 560, 430 660',
  'M-20 420 C 100 400, 200 460, 320 430 S 460 380, 520 410',
  'M-20 540 C 90 560, 210 500, 330 545 S 470 600, 520 570',
  'M150 -20 C 170 60, 130 140, 175 220',
  'M330 300 C 360 340, 340 380, 380 420',
];

const DOTS = [
  { x: 0.18, y: 0.2, c: colors.open, d: 0 },
  { x: 0.62, y: 0.14, c: colors.brand, d: 600 },
  { x: 0.8, y: 0.34, c: colors.review, d: 1200 },
  { x: 0.34, y: 0.42, c: colors.open, d: 300 },
  { x: 0.72, y: 0.52, c: colors.resolved, d: 900 },
  { x: 0.12, y: 0.6, c: colors.brand, d: 1500 },
];

function Dot({ x, y, c, d }: (typeof DOTS)[number]) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(d, withRepeat(withTiming(1, { duration: 2600, easing: Easing.out(Easing.quad) }), -1));
  }, [t, d]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - t.value), transform: [{ scale: 0.6 + t.value * 2.4 }] }));
  return (
    <View style={[styles.dotWrap, { left: `${x * 100}%`, top: `${y * 100}%` }]}>
      <Animated.View style={[styles.ring, { backgroundColor: c }, ring]} />
      <View style={[styles.dot, { backgroundColor: c, shadowColor: c }]} />
    </View>
  );
}

export function NightStreets() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 500 640" preserveAspectRatio="xMidYMid slice">
        {STREETS.map((d, i) => (
          <Path key={i} d={d} stroke="rgba(255,255,255,0.07)" strokeWidth={i % 3 === 0 ? 7 : 3} fill="none" />
        ))}
      </Svg>
      {DOTS.map((p, i) => (
        <Dot key={i} {...p} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dotWrap: { position: 'absolute', width: 10, height: 10, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 26, height: 26, borderRadius: 13 },
  dot: { width: 10, height: 10, borderRadius: 5, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
});
