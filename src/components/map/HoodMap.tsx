import Mapbox, {
  Camera,
  FillLayer,
  HeatmapLayer,
  LineLayer,
  Logger,
  MapView,
  MarkerView,
  ShapeSource,
  StyleImport,
} from '@rnmapbox/maps';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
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

if (config.mapboxToken) Mapbox.setAccessToken(config.mapboxToken);

// Mapbox etiketleri Türkçe'ye çeviremiyor; İstanbul'da etiketler zaten yerel adlarla (Türkçe) geliyor.
Logger.setLogCallback((log) => log.message.includes('applyLocalizeLabels'));

export const MUHTARLIK: [number, number] = [29.0532, 41.1151];

const STREET_ZOOM = 15.8;
const STREET_PITCH = 58;
const STREET_HEADING = -18;

/** Haritada tek iğne: mükerrer grup ise grubun başı ve bildiren sayısı (TR-02). */
export type MapPin = { problem: Problem; count: number; mine: boolean };

/** Devam eden kesinti. Alan yoksa mahallenin tamamı vurgulanır (sözleşme bölüm 9). */
export type OutageZone = { id: string; neighbourhoodId: NeighbourhoodId; type: OutageType; area: OutageArea | null };

export type HoodMapHandle = {
  flyTo: (coord: [number, number], opts?: { zoom?: number; duration?: number }) => void;
  center: () => [number, number] | null;
  recenter: () => void;
  toggle3d: () => boolean;
};

type Props = {
  ref?: Ref<HoodMapHandle>;
  /** Isı katmanı için tüm görünür kayıtlar. */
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
  /** Yalnızca konum seçerken verilir; her kare yeniden çizimi önlemek için. */
  onCenterChange?: (coord: [number, number], moving: boolean) => void;
  onMuhtarPress: () => void;
  onPresetChange?: (preset: LightPreset) => void;
};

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
  const camera = useRef<Camera>(null);
  const pitched = useRef(true);
  const lastCenter = useRef<[number, number] | null>(null);
  // Harita onPress'i çift dokunma kontrolü yüzünden gecikmeli gelir; iğneye dokunuş sonrası seçimi silmesin.
  const markerTapAt = useRef(0);
  const [preset, setPreset] = useState<LightPreset>(() => lightPresetFor());
  const [glow, setGlow] = useState(false);
  const home = getNeighbourhood(homeId);
  const homeCenter = me?.coord ?? home.center;

  useEffect(() => {
    const t = setInterval(() => setPreset(lightPresetFor()), 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => onPresetChange?.(preset), [preset, onPresetChange]);

  // Kesinti bölgeleri nefes alır gibi parlar.
  useEffect(() => {
    if (outageZones.length === 0) return;
    const t = setInterval(() => setGlow((g) => !g), 1400);
    return () => clearInterval(t);
  }, [outageZones.length]);

  useImperativeHandle(ref, () => ({
    center: () => lastCenter.current,
    flyTo(coord, opts) {
      camera.current?.setCamera({
        centerCoordinate: coord,
        zoomLevel: opts?.zoom ?? 16.6,
        pitch: pitched.current ? STREET_PITCH : 0,
        animationDuration: opts?.duration ?? 1100,
        animationMode: 'flyTo',
      });
    },
    recenter() {
      camera.current?.setCamera({
        centerCoordinate: homeCenter,
        zoomLevel: STREET_ZOOM,
        pitch: pitched.current ? STREET_PITCH : 0,
        heading: pitched.current ? STREET_HEADING : 0,
        animationDuration: 1200,
        animationMode: 'flyTo',
      });
    },
    toggle3d() {
      pitched.current = !pitched.current;
      camera.current?.setCamera({
        pitch: pitched.current ? STREET_PITCH : 0,
        heading: pitched.current ? STREET_HEADING : 0,
        animationDuration: 700,
        animationMode: 'easeTo',
      });
      return pitched.current;
    },
  }));

  // Açılışta şehirden mahalleye süzülerek inen kamera.
  const intro = useCallback(() => {
    camera.current?.setCamera({
      centerCoordinate: homeCenter,
      zoomLevel: STREET_ZOOM,
      pitch: STREET_PITCH,
      heading: STREET_HEADING,
      animationDuration: 2600,
      animationMode: 'flyTo',
    });
  }, [homeCenter]);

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

  // Her kesinti ayrı bir şekil: aynı mahallede su ve elektrik kesintisi birlikte görünür.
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

  // Aynı bölgeyi paylaşan kesintiler tek etikette toplanır.
  const outageLabels = useMemo(() => {
    const byPlace = new Map<string, { coord: [number, number]; zones: OutageZone[] }>();
    for (const o of outageZones) {
      const key = o.area ? JSON.stringify(o.area.coordinates[0]?.[0]?.slice(0, 3)) : `hood:${o.neighbourhoodId}`;
      const entry = byPlace.get(key);
      if (entry) entry.zones.push(o);
      else {
        const hood = getNeighbourhood(o.neighbourhoodId);
        // Mahalle adı merkezde yazılı; etiket biraz güneyine konur.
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

  const dark = isDarkPreset(preset);

  return (
    <MapView
      style={StyleSheet.absoluteFill}
      styleURL={MAP_STYLE_URL}
      projection="globe"
      scaleBarEnabled={false}
      compassEnabled={false}
      logoPosition={{ bottom: bottomInset + 6, left: 14 }}
      attributionPosition={{ bottom: bottomInset + 4, right: 10 }}
      onDidFinishLoadingMap={intro}
      onPress={() => {
        if (Date.now() - markerTapAt.current > 600) onSelect(null);
      }}
      onLongPress={(f) => onLongPress(f.geometry.coordinates as [number, number])}
      onCameraChanged={
        onCenterChange
          ? (s) => onCenterChange(s.properties.center as [number, number], s.gestures.isGestureActive)
          : undefined
      }
      onMapIdle={(s) => {
        lastCenter.current = s.properties.center as [number, number];
        onCenterChange?.(lastCenter.current, false);
      }}
    >
      <StyleImport id="basemap" existing config={basemapConfig(preset)} />
      <Camera
        ref={camera}
        defaultSettings={{ centerCoordinate: homeCenter, zoomLevel: 10.8, pitch: 0, heading: 0 }}
      />

      <ShapeSource id="neighbourhoods" shape={boundaries}>
        <FillLayer
          id="hood-fill"
          slot="middle"
          style={{ fillColor: colors.brand, fillOpacity: ['case', ['get', 'home'], 0.06, 0] }}
        />
        <LineLayer
          id="hood-line"
          slot="middle"
          style={{
            lineColor: ['case', ['get', 'home'], colors.brand, dark ? 'rgba(255,255,255,0.35)' : 'rgba(20,20,18,0.28)'],
            lineWidth: ['case', ['get', 'home'], 2.5, 1.2],
            lineDasharray: [2, 1.6],
          }}
        />
      </ShapeSource>

      <ShapeSource
        id="outages"
        shape={outageShapes}
        onPress={(e) => {
          const id = e.features[0]?.properties?.id;
          if (typeof id === 'string' && onOutagePress) {
            markerTapAt.current = Date.now();
            onOutagePress(id);
          }
        }}
      >
        <FillLayer
          id="outage-fill"
          slot="middle"
          style={{
            fillColor: ['match', ['get', 'type'], 'water', OUTAGE.water.color, OUTAGE.power.color],
            fillOpacity: glow ? 0.24 : 0.1,
            fillOpacityTransition: { duration: 1300, delay: 0 },
          }}
        />
        <LineLayer
          id="outage-glow"
          slot="middle"
          style={{
            lineColor: ['match', ['get', 'type'], 'water', OUTAGE.water.color, OUTAGE.power.color],
            lineWidth: 10,
            lineBlur: 8,
            lineOpacity: glow ? 0.8 : 0.35,
            lineOpacityTransition: { duration: 1300, delay: 0 },
          }}
        />
        <LineLayer
          id="outage-edge"
          slot="middle"
          filter={['get', 'drawn']}
          style={{
            lineColor: ['match', ['get', 'type'], 'water', OUTAGE.water.color, OUTAGE.power.color],
            lineWidth: 2,
          }}
        />
      </ShapeSource>

      <ShapeSource id="pulse" shape={heat}>
        <HeatmapLayer
          id="pulse-heat"
          slot="top"
          maxZoomLevel={16}
          style={{
            heatmapWeight: ['get', 'weight'],
            heatmapIntensity: ['interpolate', ['linear'], ['zoom'], 10, 0.8, 15, 1.6],
            heatmapRadius: ['interpolate', ['linear'], ['zoom'], 10, 18, 13, 34, 15.5, 60],
            heatmapOpacity: ['interpolate', ['linear'], ['zoom'], 11, 0.9, 14.2, 0.55, 15.6, 0],
            heatmapColor: [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0,
              'rgba(238,90,36,0)',
              0.2,
              'rgba(255,196,160,0.55)',
              0.45,
              'rgba(255,138,76,0.75)',
              0.75,
              'rgba(238,90,36,0.9)',
              1,
              'rgba(229,53,43,0.95)',
            ],
          }}
        />
      </ShapeSource>

      {NEIGHBOURHOODS.map((n) => (
        <MarkerView key={n.id} coordinate={n.center} minZoom={12.2} maxZoom={16.4} allowOverlap>
          <View pointerEvents="none" style={styles.hoodLabel}>
            <Text style={[styles.hoodName, dark && styles.hoodNameDark, n.id === homeId && styles.hoodHome]}>
              {n.name}
            </Text>
          </View>
        </MarkerView>
      ))}

      {outageLabels.map((l) => (
        <MarkerView key={l.key} coordinate={l.coord} minZoom={12.8} allowOverlap>
          <Pressable
            onPress={() => {
              markerTapAt.current = Date.now();
              onOutagePress?.(l.zones[0]!.id);
            }}
            hitSlop={8}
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
        </MarkerView>
      ))}

      <MarkerView coordinate={MUHTARLIK} minZoom={13.5} allowOverlap>
        <Pressable
          onPress={() => {
            markerTapAt.current = Date.now();
            onMuhtarPress();
          }}
          hitSlop={8}
          style={styles.muhtar}
        >
          <MuhtarAvatar size={42} />
          <View style={styles.muhtarTag}>
            <Text style={styles.muhtarTagText}>{t.common.muhtarOffice}</Text>
          </View>
        </Pressable>
      </MarkerView>

      {me ? (
        <MarkerView coordinate={me.coord} allowOverlap allowOverlapWithPuck>
          <MePuck name={me.name} />
        </MarkerView>
      ) : null}

      {picking
        ? null
        : pins.map(({ problem: p, count, mine }, i) => (
            <MarkerView
              key={p.id}
              coordinate={[p.lng, p.lat]}
              anchor={{ x: 0.5, y: 1 }}
              minZoom={13.4}
              allowOverlap
              isSelected={p.id === selectedId}
            >
              <Pressable
                onPress={() => {
                  markerTapAt.current = Date.now();
                  onSelect(p.id);
                }}
                hitSlop={6}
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
            </MarkerView>
          ))}
    </MapView>
  );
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
    textTransform: 'uppercase',
    color: 'rgba(20,20,18,0.45)',
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowRadius: 6,
  },
  hoodNameDark: { color: 'rgba(255,255,255,0.6)', textShadowColor: 'rgba(0,0,0,0.6)' },
  hoodHome: { color: colors.brand, fontSize: 17 },
  muhtar: { alignItems: 'center' },
  muhtarTag: {
    marginTop: -6,
    backgroundColor: colors.ink,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
  },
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
  missing: {
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 40,
  },
});
