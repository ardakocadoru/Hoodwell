import { Camera, CircleLayer, FillLayer, LineLayer, MapView, ShapeSource } from '@rnmapbox/maps';
import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { OUTAGE } from '@/lib/catalog';
import { config } from '@/lib/config';
import { useT } from '@/lib/i18n';
import { getNeighbourhood, type NeighbourhoodId } from '@/lib/neighbourhoods';
import { pointInRing, type LngLat } from '@/lib/outageArea';
import { colors, fonts, radius } from '@/lib/theme';
import type { OutageType } from '@/lib/types';
import { MAP_STYLE_URL } from './mapLook';

type Props = {
  neighbourhoodId: NeighbourhoodId;
  type: OutageType;
  /** null: mahallenin tamamı. Dizi: çizilen bölgenin köşeleri (kapanış noktası olmadan). */
  points: LngLat[] | null;
  onChange: (points: LngLat[] | null) => void;
  error?: string | null;
};

/**
 * Kesinti bölgesi (sözleşme bölüm 9). Yetkili mahallenin tamamını ya da haritaya dokunarak çizdiği alanı seçer.
 * Noktalar mahalle sınırı dışına konamaz; sunucu da ST_CoveredBy ile aynı kontrolü yapar.
 */
export function OutageAreaPicker({ neighbourhoodId, type, points, onChange, error }: Props) {
  const t = useT();
  const hood = getNeighbourhood(neighbourhoodId);
  const color = OUTAGE[type].color;
  const drawing = points !== null;

  const bounds = useMemo(() => {
    const lngs = hood.boundary.map((p) => p[0]);
    const lats = hood.boundary.map((p) => p[1]);
    return {
      ne: [Math.max(...lngs), Math.max(...lats)] as LngLat,
      sw: [Math.min(...lngs), Math.min(...lats)] as LngLat,
    };
  }, [hood]);

  const shapes = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = [
      { type: 'Feature', properties: { kind: 'hood' }, geometry: { type: 'Polygon', coordinates: [hood.boundary] } },
    ];
    const list = points ?? [];
    if (list.length >= 3)
      features.push({ type: 'Feature', properties: { kind: 'area' }, geometry: { type: 'Polygon', coordinates: [[...list, list[0]!]] } });
    else if (list.length === 2)
      features.push({ type: 'Feature', properties: { kind: 'area' }, geometry: { type: 'LineString', coordinates: list } });
    list.forEach((p, i) =>
      features.push({ type: 'Feature', properties: { kind: 'vertex', first: i === 0 }, geometry: { type: 'Point', coordinates: p } }),
    );
    return { type: 'FeatureCollection', features };
  }, [hood, points]);

  function addPoint(p: LngLat) {
    if (!pointInRing(p, hood.boundary as LngLat[])) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.selectionAsync();
    onChange([...(points ?? []), p]);
  }

  return (
    <View style={{ gap: 10 }}>
      <Text variant="caption" color={colors.ink} style={{ fontFamily: fonts.bodySemi }}>
        {t.outageScreen.areaLabel}
      </Text>
      <View style={styles.segment}>
        {([false, true] as const).map((draw) => {
          const active = drawing === draw;
          return (
            <Pressable
              key={String(draw)}
              haptic="selection"
              onPress={() => onChange(draw ? (points ?? []) : null)}
              style={[styles.segmentItem, active && styles.segmentActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Icon name={draw ? 'hand.draw.fill' : 'map'} size={15} color={active ? colors.white : colors.ink} />
              <Text style={[styles.segmentText, active && { color: colors.white }]}>
                {draw ? t.outageScreen.areaDraw : t.outageScreen.areaWhole}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {drawing && config.mapboxToken ? (
        <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOut.duration(120)} style={{ gap: 8 }}>
          <View style={[styles.map, !!error && { borderColor: colors.open }]}>
            <MapView
              style={StyleSheet.absoluteFill}
              styleURL={MAP_STYLE_URL}
              scaleBarEnabled={false}
              compassEnabled={false}
              pitchEnabled={false}
              rotateEnabled={false}
              logoEnabled={false}
              attributionPosition={{ bottom: 4, right: 6 }}
              onPress={(f) => {
                if (f.geometry.type === 'Point') addPoint(f.geometry.coordinates as LngLat);
              }}
            >
              <Camera
                defaultSettings={{ bounds: { ...bounds, paddingTop: 24, paddingBottom: 24, paddingLeft: 24, paddingRight: 24 } }}
                bounds={{ ...bounds, paddingTop: 24, paddingBottom: 24, paddingLeft: 24, paddingRight: 24 }}
                animationDuration={0}
              />
              <ShapeSource id="area-shapes" shape={shapes}>
                <FillLayer
                  id="area-hood-fill"
                  filter={['==', ['get', 'kind'], 'hood']}
                  style={{ fillColor: colors.ink, fillOpacity: 0.04 }}
                />
                <LineLayer
                  id="area-hood-line"
                  filter={['==', ['get', 'kind'], 'hood']}
                  style={{ lineColor: colors.ink, lineWidth: 1.5, lineDasharray: [2, 1.5], lineOpacity: 0.6 }}
                />
                <FillLayer
                  id="area-fill"
                  filter={['all', ['==', ['get', 'kind'], 'area'], ['==', ['geometry-type'], 'Polygon']]}
                  style={{ fillColor: color, fillOpacity: 0.25 }}
                />
                <LineLayer id="area-line" filter={['==', ['get', 'kind'], 'area']} style={{ lineColor: color, lineWidth: 2.5 }} />
                <CircleLayer
                  id="area-vertex"
                  filter={['==', ['get', 'kind'], 'vertex']}
                  style={{
                    circleRadius: ['case', ['get', 'first'], 7, 5],
                    circleColor: colors.white,
                    circleStrokeColor: color,
                    circleStrokeWidth: 3,
                  }}
                />
              </ShapeSource>
            </MapView>
          </View>
          <View style={styles.tools}>
            <Text variant="caption" style={{ flex: 1 }} color={error ? colors.open : undefined}>
              {error ?? t.outageScreen.areaHint(points?.length ?? 0)}
            </Text>
            <Pressable
              haptic="selection"
              disabled={!points?.length}
              onPress={() => onChange((points ?? []).slice(0, -1))}
              style={[styles.tool, !points?.length && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel={t.outageScreen.areaUndo}
            >
              <Icon name="arrow.uturn.backward" size={14} color={colors.ink} />
            </Pressable>
            <Pressable
              haptic="selection"
              disabled={!points?.length}
              onPress={() => onChange([])}
              style={[styles.tool, !points?.length && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel={t.outageScreen.areaClear}
            >
              <Icon name="trash.fill" size={14} color={colors.ink} />
            </Pressable>
          </View>
        </Animated.View>
      ) : (
        <Text variant="caption">{t.outageScreen.areaWholeHint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  segmentActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  segmentText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  map: { height: 280, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1.5, borderColor: colors.line },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tool: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
