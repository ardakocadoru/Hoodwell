import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { OUTAGE } from '@/lib/catalog';
import { outagePhase, outageWindow } from '@/lib/format';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { colors, fonts, radius } from '@/lib/theme';
import type { Outage } from '@/lib/types';
import { Icon } from './ui/Icon';
import { Pressable } from './ui/Pressable';
import { Text } from './ui/Text';

const PHASE_LABEL = { upcoming: 'Planlı', active: 'Devam ediyor', ended: 'Sona erdi' };

export function OutageCard({ outage, showNeighbourhood }: { outage: Outage; showNeighbourhood?: boolean }) {
  const meta = OUTAGE[outage.type];
  const phase = outagePhase(outage.startsAt, outage.endsAt);
  return (
    <Pressable
      onPress={() => router.push(`/outage/${outage.id}`)}
      scaleTo={0.98}
      style={[styles.card, phase === 'ended' && { opacity: 0.6 }]}
    >
      <View style={[styles.icon, { backgroundColor: meta.soft }]}>
        <Icon name={meta.sf} size={18} color={meta.color} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.row}>
          <Text variant="heading" style={{ fontSize: 16 }}>
            {meta.label}
          </Text>
          <View style={[styles.phase, phase === 'active' && { backgroundColor: meta.color }]}>
            <Text style={[styles.phaseText, phase === 'active' && { color: colors.white }]}>{PHASE_LABEL[phase]}</Text>
          </View>
        </View>
        {showNeighbourhood ? (
          <Text variant="caption" color={colors.ink}>
            {getNeighbourhood(outage.neighbourhoodId).name}
          </Text>
        ) : null}
        <Text variant="caption">{outageWindow(outage.startsAt, outage.endsAt)}</Text>
        <Text numberOfLines={2} style={styles.desc}>
          {outage.description}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  phase: { backgroundColor: colors.line, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  phaseText: { fontFamily: fonts.bodySemi, fontSize: 11.5, color: colors.inkSoft },
  desc: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft, marginTop: 4 },
});
