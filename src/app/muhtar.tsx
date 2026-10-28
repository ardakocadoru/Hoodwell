import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MuhtarAvatar } from '@/components/MuhtarAvatar';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';

const EXAMPLES = [
  'İkametgâh belgesini nasıl alırım?',
  'Adres değişikliği için ne gerekiyor?',
  'Muhtarlık bugün kaça kadar açık?',
];

/** Ask My Muhtar: bu demoda yalnızca arayüz. Çalışan bir asistan izlenimi verilmez. */
export default function MuhtarSheet() {
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const hood = getNeighbourhood(profile.neighbourhoodId);
  const tilt = useSharedValue(0);

  useEffect(() => {
    tilt.value = withRepeat(
      withSequence(withTiming(-6, { duration: 180 }), withTiming(6, { duration: 180 }), withTiming(0, { duration: 180 })),
      2,
    );
  }, [tilt]);
  const wave = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.hero}>
        <Animated.View style={wave}>
          <MuhtarAvatar size={104} />
        </Animated.View>
        <View style={styles.soon}>
          <Icon name="clock.fill" size={12} color={colors.white} />
          <Text style={styles.soonText}>Sonraki aşamada aktif olacak</Text>
        </View>
        <Text variant="title" align="center">
          Muhtar’a sor
        </Text>
        <Text variant="body" align="center" style={{ maxWidth: 320 }}>
          {hood.name} muhtarlığı için doğrulanmış bir kanal. Rutin sorular burada yanıtlanacak, gerisi muhtara
          düzenli bir talep olarak iletilecek.
        </Text>
      </View>

      <View style={{ gap: 8 }}>
        <Text variant="eyebrow" color={colors.inkMuted}>
          Örnek sorular
        </Text>
        {EXAMPLES.map((q, i) => (
          <Animated.View key={q} entering={FadeInDown.delay(120 + i * 70)} style={styles.example}>
            <Icon name="bubble.left.and.text.bubble.right.fill" size={14} color={colors.inkMuted} />
            <Text variant="body" style={{ flex: 1 }}>
              {q}
            </Text>
          </Animated.View>
        ))}
      </View>

      <View style={styles.input} accessibilityState={{ disabled: true }} accessible accessibilityLabel="Soru alanı şu an kapalı">
        <Text variant="body" color={colors.inkMuted} style={{ flex: 1 }}>
          Bu demoda soru gönderilemez
        </Text>
        <View style={styles.send}>
          <Icon name="lock.fill" size={14} color={colors.inkMuted} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 32, gap: 24 },
  hero: { alignItems: 'center', gap: 12 },
  soon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    height: 28,
    marginTop: 4,
  },
  soonText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.white },
  example: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    opacity: 0.7,
  },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    borderRadius: 27,
    paddingLeft: 18,
    paddingRight: 6,
    backgroundColor: colors.line,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
