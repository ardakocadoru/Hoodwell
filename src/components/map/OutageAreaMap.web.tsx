// Tarayıcı sürümü: kesinti bölgesi çizim haritası mapbox-gl ile.
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { config } from '@/lib/config';
import { colors } from '@/lib/theme';
import type { OutageAreaMapProps } from './OutageAreaMap';
import { MAP_STYLE_URL } from './mapLook';

export type { OutageAreaMapProps } from './OutageAreaMap';

export function OutageAreaMap({ bounds, shapes, color, onPress }: OutageAreaMapProps) {
  const host = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<mapboxgl.Map | null>(null);
  const press = useRef(onPress);
  useEffect(() => {
    press.current = onPress;
  });

  useEffect(() => {
    if (!host.current) return;
    mapboxgl.accessToken = config.mapboxToken!;
    // mapbox-gl kendi kapsayıcısına position: relative verir; RN Web'in mutlak yerleşimini ezmesin diye ayrı bir kutu.
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0;';
    host.current.appendChild(box);
    const m = new mapboxgl.Map({
      container: box,
      style: MAP_STYLE_URL,
      bounds: [bounds.sw, bounds.ne],
      fitBoundsOptions: { padding: 24 },
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      language: 'tr',
    });
    m.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
    m.on('style.load', () => {
      m.addSource('area-shapes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'area-hood-fill', type: 'fill', source: 'area-shapes', filter: ['==', ['get', 'kind'], 'hood'], paint: { 'fill-color': colors.ink, 'fill-opacity': 0.04 } });
      m.addLayer({ id: 'area-hood-line', type: 'line', source: 'area-shapes', filter: ['==', ['get', 'kind'], 'hood'], paint: { 'line-color': colors.ink, 'line-width': 1.5, 'line-dasharray': [2, 1.5], 'line-opacity': 0.6 } });
      m.addLayer({ id: 'area-fill', type: 'fill', source: 'area-shapes', filter: ['all', ['==', ['get', 'kind'], 'area'], ['==', ['geometry-type'], 'Polygon']], paint: { 'fill-color': color, 'fill-opacity': 0.25 } });
      m.addLayer({ id: 'area-line', type: 'line', source: 'area-shapes', filter: ['==', ['get', 'kind'], 'area'], paint: { 'line-color': color, 'line-width': 2.5 } });
      m.addLayer({
        id: 'area-vertex',
        type: 'circle',
        source: 'area-shapes',
        filter: ['==', ['get', 'kind'], 'vertex'],
        paint: { 'circle-radius': ['case', ['get', 'first'], 7, 5], 'circle-color': colors.white, 'circle-stroke-color': color, 'circle-stroke-width': 3 },
      });
      setMap(m);
    });
    m.on('click', (e) => press.current([e.lngLat.lng, e.lngLat.lat]));
    return () => {
      setMap(null);
      m.remove();
      box.remove();
    };
    // Harita bir kez kurulur; şekiller ve renk aşağıdaki effect'lerle güncellenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (map?.getSource('area-shapes') as mapboxgl.GeoJSONSource | undefined)?.setData(shapes);
  }, [map, shapes]);

  useEffect(() => {
    if (!map) return;
    map.setPaintProperty('area-fill', 'fill-color', color);
    map.setPaintProperty('area-line', 'line-color', color);
    map.setPaintProperty('area-vertex', 'circle-stroke-color', color);
  }, [map, color]);

  return <View ref={host as never} style={StyleSheet.absoluteFill} />;
}
