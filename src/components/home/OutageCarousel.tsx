import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme';
import type { Outage } from '@/lib/types';
import { OutageBanner } from './OutageBanner';

/** Mahallede birden fazla kesinti varsa bantlar yana kaydırılarak gezilir. */
export function OutageCarousel({ outages, dark, now }: { outages: Outage[]; dark: boolean; now: number }) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const current = Math.min(page, outages.length - 1);

  if (outages.length === 1) return <OutageBanner outage={outages[0]!} dark={dark} now={now} />;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {outages.map((o) => (
            <View key={o.id} style={{ width }}>
              <OutageBanner outage={o} dark={dark} now={now} />
            </View>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.dots} pointerEvents="none">
        {outages.map((o, i) => (
          <View
            key={o.id}
            style={[
              styles.dot,
              { backgroundColor: dark ? 'rgba(255,255,255,0.4)' : 'rgba(20,20,18,0.25)' },
              i === current && { backgroundColor: dark ? colors.white : colors.ink, width: 14 },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: 6 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
