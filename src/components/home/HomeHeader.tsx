import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { formatTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Neighbourhood } from '@/lib/neighbourhoods';
import { colors, fonts, radius } from '@/lib/theme';
import { useWeather } from '@/lib/useWeather';
import { MuhtarAvatar } from '../MuhtarAvatar';
import { Glass } from '../ui/Glass';
import { Icon } from '../ui/Icon';
import { Pressable } from '../ui/Pressable';
import { Text } from '../ui/Text';

type Props = { neighbourhood: Neighbourhood; openCount: number; dark: boolean };

export function HomeHeader({ neighbourhood, openCount, dark }: Props) {
  const t = useT();
  const fg = dark ? colors.white : colors.ink;
  const muted = dark ? 'rgba(255,255,255,0.6)' : colors.inkMuted;

  return (
    <View style={styles.wrap}>
      <Animated.View entering={FadeInDown.duration(500).springify().damping(18)}>
        <Pressable
          onPress={() => router.push('/muhtar')}
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={t.home.askA11y}
        >
          <Glass style={styles.ask} dark={dark} interactive>
            <View style={styles.avatar}>
              <MuhtarAvatar size={46} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.askTitle, { color: fg }]}>{t.home.askMuhtar}</Text>
              <Text numberOfLines={1} style={[styles.askHint, { color: muted }]}>
                {t.home.askHint}
              </Text>
            </View>
            <View style={styles.soon}>
              <Text style={styles.soonText}>{t.common.soon}</Text>
            </View>
          </Glass>
        </Pressable>
      </Animated.View>

      <Animated.View entering={FadeIn.delay(200).duration(500)} style={styles.row}>
        <Glass style={styles.chip} dark={dark}>
          <View style={styles.liveDot} />
          <Text style={[styles.chipStrong, { color: fg }]}>{neighbourhood.name}</Text>
          <Text style={[styles.chipMuted, { color: muted }]}>
            {openCount > 0 ? t.home.openCount(openCount) : t.home.calm}
          </Text>
        </Glass>
        <WeatherChip lat={neighbourhood.center[1]} lng={neighbourhood.center[0]} place={neighbourhood.district} dark={dark} />
      </Animated.View>
    </View>
  );
}

function WeatherChip({ lat, lng, place, dark }: { lat: number; lng: number; place: string; dark: boolean }) {
  const t = useT();
  const weather = useWeather(lat, lng);
  const fg = dark ? colors.white : colors.ink;
  const muted = dark ? 'rgba(255,255,255,0.6)' : colors.inkMuted;

  if (weather.status === 'loading') {
    return (
      <Glass style={[styles.chip, styles.weatherLoading]} dark={dark}>
        <View style={[styles.skeleton, dark && { backgroundColor: 'rgba(255,255,255,0.15)' }]} />
      </Glass>
    );
  }
  if (weather.status === 'error') {
    return (
      <Glass style={styles.chip} dark={dark}>
        <Icon name="cloud.fill" size={15} color={muted} />
        <Text style={[styles.chipMuted, { color: muted }]}>{t.weather.unavailable}</Text>
      </Glass>
    );
  }
  const w = weather.weather;
  const label = t.weather[w.kind];
  return (
    <Glass
      style={styles.chip}
      dark={dark}
      accessible
      accessibilityLabel={t.weather.a11y(place, w.temperature, label, formatTime(w.observedAt))}
    >
      <Icon name={w.sf} size={17} color={w.isDay ? colors.review : colors.neighbour} weight="medium" />
      <Text style={[styles.temp, { color: fg }]}>{w.temperature}°</Text>
      <Text style={[styles.chipMuted, { color: muted }]}>{label}</Text>
      <Text style={[styles.updated, { color: muted }]}>
        {place} · {formatTime(w.observedAt)}
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  ask: {
    height: 64,
    borderRadius: 32,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 9,
    paddingRight: 12,
    gap: 12,
  },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  askTitle: { fontFamily: fonts.displayBold, fontSize: 17, letterSpacing: -0.3 },
  askHint: { fontFamily: fonts.body, fontSize: 13, marginTop: 1 },
  soon: {
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    height: 26,
    justifyContent: 'center',
  },
  soonText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    height: 38,
    borderRadius: 19,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  chipStrong: { fontFamily: fonts.bodySemi, fontSize: 14 },
  chipMuted: { fontFamily: fonts.bodyMedium, fontSize: 13 },
  temp: { fontFamily: fonts.display, fontSize: 16, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  updated: { fontFamily: fonts.body, fontSize: 11, fontVariant: ['tabular-nums'] },
  weatherLoading: { width: 120 },
  skeleton: { flex: 1, height: 12, borderRadius: 6, backgroundColor: 'rgba(20,20,18,0.08)' },
});
