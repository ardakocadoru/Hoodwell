// Tarayıcı sürümü (canlı demo sayfası). @rnmapbox/maps web'de bu katmanların çoğunu çizemediği için
// harita doğrudan mapbox-gl ile kurulur. Dışa açılan adlar ve davranış HoodMap.tsx ile aynıdır.
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Pressable, StyleSheet, View } from 'react-native';
import { OUTAGE } from '@/lib/catalog';
import { config } from '@/lib/config';
import { useT } from '@/lib/i18n';
import { NEIGHBOURHOODS, getNeighbourhood, type NeighbourhoodId } from '@/lib/neighbourhoods';
import { colors, fonts } from '@/lib/theme';
import { areaCenter, type OutageArea } from '@/lib/outageArea';
import type { OutageType, Problem } from '@/lib/types';
import { MuhtarAvatar } from '../MuhtarAvatar';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { MePuck } from './MePuck';
import { basemapConfig, isDarkPreset, lightPresetFor, MAP_STYLE_URL, type LightPreset } from './mapLook';
import { ProblemPin } from './ProblemPin';

export const MUHTARLIK: [number, number] = [29.0532, 41.1151];

const STREET_ZOOM = 15.8;
const STREET_PITCH = 58;
const STREET_HEADING = -18;

export type MapPin = { problem: Problem; count: number; mine: boolean };
export type OutageZone = { id: string; neighbourhoodId: NeighbourhoodId; type: OutageType; area: OutageArea | null };
export type HoodMapHandle = {
  flyTo: (coord: [number, number], opts?: { zoom?: number; duration?: number }) => void;
  center: () => [number, number] | null;
  recenter: () => void;
  toggle3d: () => boolean;
};

type Props = {
  ref?: Ref<HoodMapHandle>;
  problems: Problem[];
  pins: MapPin[];
  outageZones: OutageZone[];
  onOutagePress?: (id: string) => void;
  homeId: NeighbourhoodId;
  me: { coord: [number, number]; name: string } | null;
  selectedId: string | null;
  freshIds: ReadonlySet<string>;
  picking: boolean;
  bottomInset: number;
  onSelect: (id: string | null) => void;
  onLongPress: (coord: [number, number]) => void;
  onCenterChange?: (coord: [number, number], moving: boolean) => void;
  onMuhtarPress: () => void;
  onPresetChange?: (preset: LightPreset) => void;
};

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const outageColor: mapboxgl.ExpressionSpecification = ['match', ['get', 'type'], 'water', OUTAGE.water.color, OUTAGE.power.color];

export function HoodMap(props: Props) {
  if (!config.mapboxToken) return <MissingToken />;
  return <HoodMapInner {...props} />;
}

function HoodMapInner({
  ref,
  problems,
  pins,
  outageZones,
  onOutagePress,
  homeId,
  me,
  selectedId,
  freshIds,
  picking,
  bottomInset,
  onSelect,
  onLongPress,
  onCenterChange,
  onMuhtarPress,
  onPresetChange,
}: Props) {
  const t = useT();
  const host = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<mapboxgl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const pitched = useRef(true);
  const lastCenter = useRef<[number, number] | null>(null);
  const markerTapAt = useRef(0);
  const [preset, setPreset] = useState<LightPreset>(() => lightPresetFor());
  const [glow, setGlow] = useState(false);
  const home = getNeighbourhood(homeId);
  const homeCenter = me?.coord ?? home.center;

  // Olay dinleyicileri haritayı yeniden kurmadan en son prop'ları görsün.
  const latest = useRef({ onSelect, onLongPress, onCenterChange, onOutagePress, homeCenter });
  useEffect(() => {
    latest.current = { onSelect, onLongPress, onCenterChange, onOutagePress, homeCenter };
  });

  useEffect(() => {
    const timer = setInterval(() => setPreset(lightPresetFor()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => onPresetChange?.(preset), [preset, onPresetChange]);

  useEffect(() => {
    if (outageZones.length === 0) return;
    const timer = setInterval(() => setGlow((g) => !g), 1400);
    return () => clearInterval(timer);
  }, [outageZones.length]);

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
      projection: 'globe',
      center: latest.current.homeCenter,
      zoom: 10.8,
      pitch: 0,
      bearing: 0,
      attributionControl: false,
      language: 'tr',
    });
    m.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');

    m.on('style.load', () => {
      if (m.getSource('neighbourhoods')) return;
      m.addSource('neighbourhoods', { type: 'geojson', data: EMPTY });
      m.addLayer({ id: 'hood-fill', type: 'fill', source: 'neighbourhoods', slot: 'middle', paint: { 'fill-color': colors.brand, 'fill-opacity': ['case', ['get', 'home'], 0.06, 0] } });
      m.addLayer({ id: 'hood-line', type: 'line', source: 'neighbourhoods', slot: 'middle', paint: { 'line-color': colors.brand, 'line-width': ['case', ['get', 'home'], 2.5, 1.2], 'line-dasharray': [2, 1.6] } });
      m.addSource('outages', { type: 'geojson', data: EMPTY });
      m.addLayer({ id: 'outage-fill', type: 'fill', source: 'outages', slot: 'middle', paint: { 'fill-color': outageColor, 'fill-opacity': 0.1, 'fill-opacity-transition': { duration: 1300, delay: 0 } } });
      m.addLayer({ id: 'outage-glow', type: 'line', source: 'outages', slot: 'middle', paint: { 'line-color': outageColor, 'line-width': 10, 'line-blur': 8, 'line-opacity': 0.35, 'line-opacity-transition': { duration: 1300, delay: 0 } } });
      m.addLayer({ id: 'outage-edge', type: 'line', source: 'outages', slot: 'middle', filter: ['get', 'drawn'], paint: { 'line-color': outageColor, 'line-width': 2 } });
      m.addSource('pulse', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'pulse-heat',
        type: 'heatmap',
        source: 'pulse',
        slot: 'top',
        maxzoom: 16,
        paint: {
          'heatmap-weight': ['get', 'weight'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 15, 1.6],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 18, 13, 34, 15.5, 60],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.9, 14.2, 0.55, 15.6, 0],
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(238,90,36,0)',
            0.2, 'rgba(255,196,160,0.55)',
            0.45, 'rgba(255,138,76,0.75)',
            0.75, 'rgba(238,90,36,0.9)',
            1, 'rgba(229,53,43,0.95)',
          ],
        },
      });
      setReady(true);
      // Açılışta şehirden mahalleye süzülerek inen kamera.
      const c = latest.current.homeCenter;
      m.flyTo({ center: c, zoom: STREET_ZOOM, pitch: STREET_PITCH, bearing: STREET_HEADING, duration: 2600, essential: true });
    });
    m.on('click', (e) => {
      const hit = m.getLayer('outage-fill') ? m.queryRenderedFeatures(e.point, { layers: ['outage-fill'] }) : [];
      const id = hit[0]?.properties?.id;
      if (typeof id === 'string' && latest.current.onOutagePress) {
        markerTapAt.current = Date.now();
        latest.current.onOutagePress(id);
        return;
      }
      if (Date.now() - markerTapAt.current > 600) latest.current.onSelect(null);
    });
    m.on('contextmenu', (e) => latest.current.onLongPress([e.lngLat.lng, e.lngLat.lat]));
    m.on('move', (e) => {
      const c = m.getCenter();
      latest.current.onCenterChange?.([c.lng, c.lat], !!(e as { originalEvent?: unknown }).originalEvent);
    });
    m.on('moveend', () => {
      const c = m.getCenter();
      lastCenter.current = [c.lng, c.lat];
      latest.current.onCenterChange?.(lastCenter.current, false);
    });

    setMap(m);
    return () => {
      setReady(false);
      setMap(null);
      m.remove();
      box.remove();
    };
  }, []);

  // Uygulamanın Standard stil ayarları ve saatine göre ışık.
  useEffect(() => {
    if (!map || !ready) return;
    for (const [key, value] of Object.entries(basemapConfig(preset))) {
      if (value !== undefined) map.setConfigProperty('basemap', key, value);
    }
    const dark = isDarkPreset(preset);
    map.setPaintProperty('hood-line', 'line-color', ['case', ['get', 'home'], colors.brand, dark ? 'rgba(255,255,255,0.35)' : 'rgba(20,20,18,0.28)']);
  }, [map, ready, preset]);

  useEffect(() => {
    if (!map) return;
    const bottom = `${bottomInset + 4}px`;
    map.getContainer().querySelectorAll<HTMLElement>('.mapboxgl-ctrl-bottom-left, .mapboxgl-ctrl-bottom-right').forEach((el) => {
      el.style.bottom = bottom;
    });
  }, [map, bottomInset]);

  useImperativeHandle(ref, () => ({
    center: () => lastCenter.current,
    flyTo(coord, opts) {
      map?.flyTo({ center: coord, zoom: opts?.zoom ?? 16.6, pitch: pitched.current ? STREET_PITCH : 0, duration: opts?.duration ?? 1100, essential: true });
    },
    recenter() {
      map?.flyTo({
        center: homeCenter,
        zoom: STREET_ZOOM,
        pitch: pitched.current ? STREET_PITCH : 0,
        bearing: pitched.current ? STREET_HEADING : 0,
        duration: 1200,
        essential: true,
      });
    },
    toggle3d() {
      pitched.current = !pitched.current;
      map?.easeTo({ pitch: pitched.current ? STREET_PITCH : 0, bearing: pitched.current ? STREET_HEADING : 0, duration: 700 });
      return pitched.current;
    },
  }));

  const boundaries = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: NEIGHBOURHOODS.map((n) => ({
        type: 'Feature',
        id: n.id,
        properties: { id: n.id, home: n.id === homeId },
        geometry: { type: 'Polygon', coordinates: [n.boundary] },
      })),
    }),
    [homeId],
  );

  const outageShapes = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: outageZones.map((o) => ({
        type: 'Feature',
        id: o.id,
        properties: { id: o.id, type: o.type, drawn: !!o.area },
        geometry: o.area ?? { type: 'Polygon', coordinates: [getNeighbourhood(o.neighbourhoodId).boundary] },
      })),
    }),
    [outageZones],
  );

  const outageLabels = useMemo(() => {
    const byPlace = new Map<string, { coord: [number, number]; zones: OutageZone[] }>();
    for (const o of outageZones) {
      const key = o.area ? JSON.stringify(o.area.coordinates[0]?.[0]?.slice(0, 3)) : `hood:${o.neighbourhoodId}`;
      const entry = byPlace.get(key);
      if (entry) entry.zones.push(o);
      else {
        const hood = getNeighbourhood(o.neighbourhoodId);
        const coord: [number, number] = o.area ? areaCenter(o.area) : [hood.center[0], hood.center[1] - 0.0016];
        byPlace.set(key, { coord, zones: [o] });
      }
    }
    return [...byPlace.entries()].map(([key, v]) => ({ key, ...v }));
  }, [outageZones]);

  const heat = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: problems
        .filter((p) => p.status !== 'resolved')
        .map((p) => ({
          type: 'Feature',
          properties: { weight: p.status === 'open' ? 1 : 0.6 },
          geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        })),
    }),
    [problems],
  );

  useEffect(() => {
    if (!map || !ready) return;
    (map.getSource('neighbourhoods') as mapboxgl.GeoJSONSource | undefined)?.setData(boundaries);
    (map.getSource('outages') as mapboxgl.GeoJSONSource | undefined)?.setData(outageShapes);
    (map.getSource('pulse') as mapboxgl.GeoJSONSource | undefined)?.setData(heat);
  }, [map, ready, boundaries, outageShapes, heat]);

  useEffect(() => {
    if (!map || !ready) return;
    map.setPaintProperty('outage-fill', 'fill-opacity', glow ? 0.24 : 0.1);
    map.setPaintProperty('outage-glow', 'line-opacity', glow ? 0.8 : 0.35);
  }, [map, ready, glow]);

  const dark = isDarkPreset(preset);

  return (
    // Kendi yığın bağlamı: harita işaretleri üstteki kartların (muhtar, hava durumu) altında kalır.
    <View style={[StyleSheet.absoluteFill, { zIndex: 0, isolation: 'isolate' } as object]}>
      <View ref={host as never} style={StyleSheet.absoluteFill} />
      {map && ready ? (
        <>
          {NEIGHBOURHOODS.map((n) => (
            <Marker key={n.id} map={map} coord={n.center} minZoom={12.2} maxZoom={16.4}>
              <View pointerEvents="none" style={styles.hoodLabel}>
                <Text style={[styles.hoodName, dark && styles.hoodNameDark, n.id === homeId && styles.hoodHome]}>
                  {n.name.toLocaleUpperCase('tr-TR')}
                </Text>
              </View>
            </Marker>
          ))}

          {outageLabels.map((l) => (
            <Marker key={l.key} map={map} coord={l.coord} minZoom={12.8}>
              <Pressable
                onPress={() => {
                  markerTapAt.current = Date.now();
                  onOutagePress?.(l.zones[0]!.id);
                }}
                style={styles.outageTag}
                accessibilityRole="button"
                accessibilityLabel={l.zones.map((z) => t.outage[z.type]).join(', ')}
              >
                {l.zones.map((z) => (
                  <View key={z.id} style={[styles.outageDot, { backgroundColor: OUTAGE[z.type].color }]}>
                    <Icon name={OUTAGE[z.type].sf} size={11} color={colors.white} />
                  </View>
                ))}
                <Text style={styles.outageTagText}>{t.map.outageZone(l.zones.length)}</Text>
              </Pressable>
            </Marker>
          ))}

          <Marker map={map} coord={MUHTARLIK} minZoom={13.5}>
            <Pressable
              onPress={() => {
                markerTapAt.current = Date.now();
                onMuhtarPress();
              }}
              style={styles.muhtar}
            >
              <MuhtarAvatar size={42} />
              <View style={styles.muhtarTag}>
                <Text style={styles.muhtarTagText}>{t.common.muhtarOffice}</Text>
              </View>
            </Pressable>
          </Marker>

          {me ? (
            <Marker map={map} coord={me.coord}>
              <MePuck name={me.name} />
            </Marker>
          ) : null}

          {picking
            ? null
            : pins.map(({ problem: p, count, mine }, i) => (
                <Marker key={p.id} map={map} coord={[p.lng, p.lat]} anchor="bottom" minZoom={13.4} raised={p.id === selectedId}>
                  <Pressable
                    onPress={() => {
                      markerTapAt.current = Date.now();
                      onSelect(p.id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.categories[p.category].label}, ${t.status[p.status]}${count > 1 ? `, ${t.map.reportersA11y(count)}` : ''}`}
                  >
                    <ProblemPin
                      category={p.category}
                      status={p.status}
                      selected={p.id === selectedId}
                      isNew={freshIds.has(p.id)}
                      mine={mine}
                      count={count}
                      delay={freshIds.has(p.id) ? 0 : 900 + i * 45}
                    />
                  </Pressable>
                </Marker>
              ))}
        </>
      ) : null}
    </View>
  );
}

/** React içeriğini haritadaki bir noktaya bağlar; yakınlaştırma aralığı dışında gizlenir. */
function Marker({
  map,
  coord,
  anchor = 'center',
  minZoom = 0,
  maxZoom = 24,
  raised = false,
  children,
}: {
  map: mapboxgl.Map;
  coord: [number, number];
  anchor?: mapboxgl.Anchor;
  minZoom?: number;
  maxZoom?: number;
  raised?: boolean;
  children: ReactNode;
}) {
  const [el] = useState(() => document.createElement('div'));
  const marker = useRef<mapboxgl.Marker | null>(null);

  useEffect(() => {
    const m = new mapboxgl.Marker({ element: el, anchor }).setLngLat(coord).addTo(map);
    marker.current = m;
    return () => {
      m.remove();
      marker.current = null;
    };
    // Konum ayrı effect'te güncellenir; işaretçi yalnızca harita ya da çapa değişince yeniden kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, el, anchor]);

  useEffect(() => {
    marker.current?.setLngLat(coord);
  }, [coord]);

  useEffect(() => {
    const update = () => {
      const z = map.getZoom();
      // İşaretçinin kabı mapbox'a ait bir DOM düğümü; görünürlüğü doğrudan ayarlanır.
      // eslint-disable-next-line react-hooks/immutability
      el.style.display = z >= minZoom && z <= maxZoom ? '' : 'none';
    };
    update();
    map.on('zoom', update);
    return () => {
      map.off('zoom', update);
    };
  }, [map, el, minZoom, maxZoom]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    el.style.zIndex = raised ? '2' : '';
  }, [el, raised]);

  return createPortal(children, el);
}

function MissingToken() {
  const t = useT();
  return (
    <View style={[StyleSheet.absoluteFill, styles.missing]}>
      <Icon name="map" size={40} color={colors.brand} />
      <Text variant="heading" color={colors.white} align="center">
        {t.map.tokenMissing}
      </Text>
      <Text variant="caption" align="center" style={{ color: 'rgba(255,255,255,0.6)' }}>
        {t.map.tokenHint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hoodLabel: { paddingHorizontal: 6, paddingVertical: 2 },
  hoodName: {
    fontFamily: fonts.display,
    fontSize: 15,
    letterSpacing: 2.4,
    color: 'rgba(20,20,18,0.45)',
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowRadius: 6,
  },
  hoodNameDark: { color: 'rgba(255,255,255,0.6)', textShadowColor: 'rgba(0,0,0,0.6)' },
  hoodHome: { color: colors.brand, fontSize: 17 },
  muhtar: { alignItems: 'center' },
  muhtarTag: { marginTop: -6, backgroundColor: colors.ink, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  muhtarTagText: { fontFamily: fonts.bodyBold, fontSize: 10, color: colors.white, letterSpacing: 0.3 },
  outageTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.ink,
    paddingLeft: 4,
    paddingRight: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.white,
  },
  outageDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  outageTagText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.white, marginLeft: 2 },
  missing: { backgroundColor: colors.night, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 40 },
});
