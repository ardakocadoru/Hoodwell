import { Camera, CircleLayer, FillLayer, LineLayer, MapView, ShapeSource } from '@rnmapbox/maps';
import { StyleSheet } from 'react-native';
import type { LngLat } from '@/lib/outageArea';
import { colors } from '@/lib/theme';
import { MAP_STYLE_URL } from './mapLook';

export type OutageAreaMapProps = {
  bounds: { ne: LngLat; sw: LngLat };
  shapes: GeoJSON.FeatureCollection;
  color: string;
  onPress: (point: LngLat) => void;
};

/** Kesinti bölgesi çizim haritası. Web sürümü OutageAreaMap.web.tsx. */
export function OutageAreaMap({ bounds, shapes, color, onPress }: OutageAreaMapProps) {
  const padded = { ...bounds, paddingTop: 24, paddingBottom: 24, paddingLeft: 24, paddingRight: 24 };
  return (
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
        if (f.geometry.type === 'Point') onPress(f.geometry.coordinates as LngLat);
      }}
    >
      <Camera defaultSettings={{ bounds: padded }} bounds={padded} animationDuration={0} />
      <ShapeSource id="area-shapes" shape={shapes}>
        <FillLayer id="area-hood-fill" filter={['==', ['get', 'kind'], 'hood']} style={{ fillColor: colors.ink, fillOpacity: 0.04 }} />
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
  );
}
