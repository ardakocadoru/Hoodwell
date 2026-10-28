import type { StandardStyleConfig } from '@rnmapbox/maps';

export type LightPreset = NonNullable<StandardStyleConfig['lightPreset']>;

/** İstanbul saatine göre harita ışığı: şafak, gündüz, alacakaranlık, gece. */
export function lightPresetFor(date = new Date()): LightPreset {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 6 && h < 8) return 'dawn';
  if (h >= 8 && h < 17.5) return 'day';
  if (h >= 17.5 && h < 19.5) return 'dusk';
  return 'night';
}

export const isDarkPreset = (p: LightPreset) => p === 'night' || p === 'dusk';

// Snap Map'teki gibi canlı ama Hoodwell paletine yaslanan Standard stil ayarları.
export function basemapConfig(preset: LightPreset): StandardStyleConfig {
  const day = !isDarkPreset(preset);
  return {
    lightPreset: preset,
    theme: 'default',
    font: 'Inter',
    show3dObjects: true,
    show3dBuildings: true,
    showPointOfInterestLabels: false,
    showTransitLabels: false,
    showPedestrianRoads: true,
    showPlaceLabels: true,
    showRoadLabels: true,
    ...(day
      ? {
          colorLand: '#F4F0E8',
          colorWater: '#74C3F7',
          colorGreenspaces: '#A9E09A',
          colorRoads: '#FFFFFF',
          colorBuildings: '#F7F2EC',
          colorEducation: '#F3E3FF',
          colorMedical: '#FFE1E1',
        }
      : {}),
  };
}

export const MAP_STYLE_URL = 'mapbox://styles/mapbox/standard';
