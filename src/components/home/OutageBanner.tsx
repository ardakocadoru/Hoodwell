import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { OUTAGE } from '@/lib/catalog';
import { outagePhase, outageWindow } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { colors, fonts } from '@/lib/theme';
import type { Outage } from '@/lib/types';
import { Glass } from '../ui/Glass';
import { Icon } from '../ui/Icon';
import { Pressable } from '../ui/Pressable';
import { Text } from '../ui/Text';

export function OutageBanner({ outage, dark, now }: { outage: Outage; dark: boolean; now: number }) {
  const t = useT();
  const meta = OUTAGE[outage.type];
  const phase = outagePhase(outage.startsAt, outage.endsAt, now);
  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOutUp}>
      <Pressable onPress={() => router.push(`/outage/${outage.id}`)} scaleTo={0.98}>
        <Glass style={styles.card} dark={dark} tint={dark ? undefined : meta.soft}>
          <View style={[styles.icon, { backgroundColor: meta.color }]}>
            <Icon name={meta.sf} size={18} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: dark ? colors.white : colors.ink }]}>{t.outage[outage.type]}</Text>
              <View style={[styles.phase, { backgroundColor: phase === 'active' ? meta.color : colors.ink }]}>
                <Text style={styles.phaseText}>{phase === 'active' ? t.phase.now : t.phase.upcoming}</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={[styles.window, { color: dark ? 'rgba(255,255,255,0.7)' : colors.inkSoft }]}>
              {outageWindow(outage.startsAt, outage.endsAt)}
            </Text>
          </View>
          <Icon name="chevron.right" size={14} color={dark ? 'rgba(255,255,255,0.5)' : colors.inkMuted} />
        </Glass>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 10, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.bodySemi, fontSize: 15 },
  phase: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1.5 },
  phaseText: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.white, letterSpacing: 0.3 },
  window: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
});
