import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeHeader } from '@/components/home/HomeHeader';
import { OutageCarousel } from '@/components/home/OutageCarousel';
import { ProblemPeek } from '@/components/home/ProblemPeek';
import { HoodMap, type HoodMapHandle } from '@/components/map/HoodMap';
import { isDarkPreset, lightPresetFor, type LightPreset } from '@/components/map/mapLook';
import { Button } from '@/components/ui/Button';
import { FocusedStatusBar } from '@/components/ui/FocusedStatusBar';
import { OfflineStatus } from '@/components/OfflineStatus';
import { Glass } from '@/components/ui/Glass';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { groupProblems } from '@/lib/duplicates';
import { outagePhase } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { getNeighbourhood, neighbourhoodAt } from '@/lib/neighbourhoods';
import { useData, useSession, useUi } from '@/lib/store';
import { colors, fonts, shadow } from '@/lib/theme';
import { isOnMap } from '@/lib/visibility';

const TAB_CLEARANCE = Platform.OS === 'ios' ? 62 : 84;

export default function MapScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const profile = useSession((s) => s.profile)!;
  const problems = useData((s) => s.problems);
  const outages = useData((s) => s.outages);
  const { focusProblemId, freshIds, consumeFocus } = useUi();
  const map = useRef<HoodMapHandle>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [center, setCenter] = useState<[number, number] | null>(null);
  const [moving, setMoving] = useState(false);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [is3d, setIs3d] = useState(true);
  const [preset, setPreset] = useState<LightPreset>(() => lightPresetFor());
  const dark = isDarkPreset(preset);

  const home = getNeighbourhood(profile.neighbourhoodId);
  const bottom = insets.bottom + TAB_CLEARANCE;

  // Konum yalnızca kullanıcının kendisine gösterilir; hizmet bölgesi dışındaysa haritaya konmaz.
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const apply = ({ coords }: Location.LocationObject) => {
        const c: [number, number] = [coords.longitude, coords.latitude];
        setMe(neighbourhoodAt(c[0], c[1]) ? c : null);
      };
      sub =await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 15 }, apply);
    })();
    return () => sub?.remove();
  }, []);

  // Planlı kesinti başladığında bant ve harita parlaması kendiliğinden güncellensin.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const homeOutages = useMemo(
    () =>
      outages
        .filter((o) => o.neighbourhoodId === profile.neighbourhoodId && outagePhase(o, now) !== 'ended')
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [outages, profile.neighbourhoodId, now],
  );

  const outageZones = useMemo(
    () =>
      outages
        .filter((o) => outagePhase(o, now) === 'active')
        .map((o) => ({ id: o.id, neighbourhoodId: o.neighbourhoodId, type: o.type, area: o.area })),
    [outages, now],
  );

  // Çözülen bildirim onaydan 24 saat sonra haritadan kalkar; kayıt silinmez.
  const mapProblems = useMemo(() => problems.filter((p) => isOnMap(p, now)), [problems, now]);
  // Mükerrer bildirimler tek iğnede ve "X kişi bildirdi" bilgisiyle gösterilir (TR-02).
  const groups = useMemo(() => groupProblems(mapProblems), [mapProblems]);
  const pins = useMemo(() => groups.map((g) => ({ problem: g.lead, count: g.count, mine: g.mine })), [groups]);
  const leadOf = useCallback(
    (id: string) => groups.find((g) => g.members.some((m) => m.id === id))?.lead.id ?? id,
    [groups],
  );

  useEffect(() => {
    if (!focusProblemId) return;
    const p = problems.find((x) => x.id === focusProblemId);
    if (!p) return;
    // Form sayfası kapanırken harita bildirime uçar; seçim aynı karede değil, kapanıştan sonra yapılır.
    // Odak, zamanlayıcının içinde tüketilir: önce tüketilirse effect yeniden çalışıp zamanlayıcıyı iptal eder.
    const t = setTimeout(() => {
      consumeFocus();
      setPicking(false);
      setSelectedId(leadOf(p.id));
      setTimeout(() => map.current?.flyTo([p.lng, p.lat], { zoom: 17 }), 350);
    }, 0);
    return () => clearTimeout(t);
  }, [focusProblemId, problems, consumeFocus, leadOf]);

  const openCount = problems.filter((p) => p.neighbourhoodId === profile.neighbourhoodId && p.status !== 'resolved').length;
  const selectedGroup = groups.find((g) => g.lead.id === selectedId) ?? null;

  const onCenterChange = useCallback((c: [number, number], isMoving: boolean) => {
    setCenter(c);
    setMoving(isMoving);
  }, []);

  function startPicking(at?: [number, number]) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedId(null);
    setPicking(true);
    const target = at ?? map.current?.center() ?? me ?? home.center;
    setCenter(target);
    map.current?.flyTo(target, { zoom: 17.2, duration: 900 });
  }

  const pickedHood = center ? neighbourhoodAt(center[0], center[1]) : null;

  function confirmLocation() {
    if (!center || !pickedHood) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push({ pathname: '/report', params: { lat: center[1].toFixed(6), lng: center[0].toFixed(6) } });
  }

  return (
    <View style={styles.root}>
      <FocusedStatusBar style={dark ? 'light' : 'dark'} />
      <HoodMap
        ref={map}
        problems={mapProblems}
        pins={pins}
        outageZones={outageZones}
        onOutagePress={(id) => router.push(`/outage/${id}`)}
        homeId={profile.neighbourhoodId}
        me={me ? { coord: me, name: profile.fullName } : null}
        selectedId={selectedId}
        freshIds={freshIds}
        picking={picking}
        bottomInset={bottom}
        onSelect={(id) => {
          if (id) Haptics.selectionAsync();
          setSelectedId(id);
          const p = problems.find((x) => x.id === id);
          if (p) map.current?.flyTo([p.lng, p.lat], { zoom: 16.8, duration: 700 });
        }}
        onLongPress={(c) => startPicking(c)}
        onCenterChange={picking ? onCenterChange : undefined}
        onMuhtarPress={() => router.push('/muhtar')}
        onPresetChange={setPreset}
      />

      {/* Üst katman */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        {picking ? (
          <Animated.View entering={FadeInDown} exiting={FadeOut}>
            <Glass style={styles.pickHint} dark={dark}>
              <View style={styles.pickStep}>
                <Text style={styles.pickStepText}>1</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="heading" color={dark ? colors.white : colors.ink}>
                  {t.home.pickTitle}
                </Text>
                <Text variant="caption" color={dark ? 'rgba(255,255,255,0.65)' : colors.inkMuted}>
                  {t.home.pickHint}
                </Text>
              </View>
            </Glass>
          </Animated.View>
        ) : (
          <>
            <HomeHeader neighbourhood={home} openCount={openCount} dark={dark} />
            <OfflineStatus />
            {homeOutages.length ? <OutageCarousel outages={homeOutages} dark={dark} now={now} /> : null}
          </>
        )}
      </View>

      {picking ? <CenterPin lifted={moving} valid={!!pickedHood} /> : null}

      {/* Sağ kontroller */}
      {!picking ? (
        <Animated.View entering={FadeIn.delay(500)} style={[styles.controls, { bottom: bottom + 92 }]}>
          <MapButton
            icon="location.north.fill"
            label={t.home.recenter}
            dark={dark}
            onPress={() => {
              setSelectedId(null);
              map.current?.recenter();
            }}
          />
          <MapButton
            icon={is3d ? 'map' : 'cube.fill'}
            label={is3d ? t.home.flatView : t.home.view3d}
            dark={dark}
            onPress={() => setIs3d(map.current?.toggle3d() ?? true)}
          />
        </Animated.View>
      ) : null}

      {/* Alt katman */}
      <View style={[styles.bottom, { paddingBottom: bottom + 12 }]} pointerEvents="box-none">
        {picking ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOutDown} style={[styles.pickCard, shadow.float]}>
            <View style={styles.pickRow}>
              <Icon
                name={pickedHood ? 'mappin.and.ellipse' : 'exclamationmark.triangle.fill'}
                size={20}
                color={pickedHood ? colors.brand : colors.open}
              />
              <View style={{ flex: 1 }}>
                <Text variant="heading">
                  {pickedHood ? t.hood.full(pickedHood.name) : t.home.outOfArea}
                </Text>
                <Text variant="caption">
                  {pickedHood
                    ? `${pickedHood.district} · ${center![1].toFixed(5)}, ${center![0].toFixed(5)}`
                    : t.home.outOfAreaHint}
                </Text>
              </View>
            </View>
            <View style={styles.pickActions}>
              <Button label={t.common.cancel} variant="secondary" size="md" onPress={() => setPicking(false)} style={{ flex: 1 }} />
              <Button
                label={t.home.useLocation}
                size="md"
                icon="checkmark"
                disabled={!pickedHood || moving}
                onPress={confirmLocation}
                style={{ flex: 1.6 }}
              />
            </View>
          </Animated.View>
        ) : selectedGroup ? (
          <ProblemPeek problem={selectedGroup.lead} mine={selectedGroup.mine} count={selectedGroup.count} />
        ) : (
          <Animated.View entering={FadeInDown.delay(700).springify().damping(16)} exiting={FadeOutDown} style={styles.fabRow}>
            <Pressable
              onPress={() => startPicking()}
              haptic="medium"
              style={[styles.fab, shadow.float]}
              accessibilityRole="button"
              accessibilityLabel={t.home.report}
            >
              <View style={styles.fabPlus}>
                <Icon name="plus" size={18} color={colors.brand} weight="bold" />
              </View>
              <Text style={styles.fabText}>{t.home.report}</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

function MapButton({
  icon,
  label,
  dark,
  onPress,
}: {
  icon: 'location.north.fill' | 'map' | 'cube.fill';
  label: string;
  dark: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button">
      <Glass style={styles.mapBtn} dark={dark} interactive>
        <Icon name={icon} size={18} color={dark ? colors.white : colors.ink} />
      </Glass>
    </Pressable>
  );
}

/** Konum seçerken ekranın ortasında duran, harita hareket ederken havaya kalkan iğne. */
function CenterPin({ lifted, valid }: { lifted: boolean; valid: boolean }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withSpring(lifted ? -14 : 0, { damping: 12, stiffness: 260 }));
    if (!lifted) Haptics.selectionAsync();
  }, [lifted, y]);
  const pin = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + y.value / 40,
    transform: [{ scale: 1 + y.value / 30 }],
  }));
  const color = valid ? colors.open : colors.inkMuted;

  return (
    <View style={styles.centerWrap} pointerEvents="none">
      <Animated.View style={[styles.centerShadow, shadowStyle]} />
      <Animated.View style={[styles.centerPin, pin]}>
        <View style={[styles.centerHead, { backgroundColor: color }]}>
          <View style={styles.centerCore} />
        </View>
        <View style={[styles.centerStem, { backgroundColor: color }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.night },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 14, gap: 10 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14 },
  controls: { position: 'absolute', right: 14, gap: 10 },
  mapBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  fabRow: { alignItems: 'center' },
  fab: {
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.brand,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 22,
    gap: 10,
  },
  fabPlus: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabText: { fontFamily: fonts.bodySemi, fontSize: 17, color: colors.white, letterSpacing: -0.2 },
  pickHint: { borderRadius: 24, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickStep: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickStepText: { fontFamily: fonts.display, fontSize: 15, color: colors.white },
  pickCard: { backgroundColor: colors.card, borderRadius: 28, padding: 16, gap: 14 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickActions: { flexDirection: 'row', gap: 10 },
  centerWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  centerShadow: {
    position: 'absolute',
    width: 16,
    height: 6,
    borderRadius: 4,
    backgroundColor: '#000',
  },
  centerPin: { alignItems: 'center', marginBottom: 52 },
  centerHead: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.pin,
  },
  centerCore: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.white },
  centerStem: { width: 3, height: 18, borderRadius: 2, marginTop: -1 },
});
