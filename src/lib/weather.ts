import type { SFSymbol } from 'expo-symbols';
import type { Dict } from './i18n';

export type WeatherKind = Exclude<keyof Dict['weather'], 'unavailable' | 'a11y'>;

export type Weather = {
  temperature: number;
  feelsLike: number;
  code: number;
  isDay: boolean;
  kind: WeatherKind;
  sf: SFSymbol;
  observedAt: string;
};

// WMO hava kodları → açıklama anahtarı ve SF Symbol
function describe(code: number, isDay: boolean): { kind: WeatherKind; sf: SFSymbol } {
  if (code === 0) return { kind: isDay ? 'clear' : 'clearNight', sf: isDay ? 'sun.max.fill' : 'moon.stars.fill' };
  if (code <= 2) return { kind: 'partlyCloudy', sf: isDay ? 'cloud.sun.fill' : 'cloud.moon.fill' };
  if (code === 3) return { kind: 'overcast', sf: 'cloud.fill' };
  if (code === 45 || code === 48) return { kind: 'fog', sf: 'cloud.fog.fill' };
  if (code >= 51 && code <= 57) return { kind: 'drizzle', sf: 'cloud.drizzle.fill' };
  if (code >= 61 && code <= 67) return { kind: 'rain', sf: 'cloud.rain.fill' };
  if (code >= 71 && code <= 77) return { kind: 'snow', sf: 'cloud.snow.fill' };
  if (code >= 80 && code <= 82) return { kind: 'showers', sf: 'cloud.heavyrain.fill' };
  if (code >= 85 && code <= 86) return { kind: 'snowShowers', sf: 'cloud.snow.fill' };
  if (code >= 95) return { kind: 'thunder', sf: 'cloud.bolt.rain.fill' };
  return { kind: 'variable', sf: 'cloud.fill' };
}

/** Open-Meteo: anahtar gerektirmeyen gerçek servis. */
export async function fetchWeather(lat: number, lng: number, signal?: AbortSignal): Promise<Weather> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    '&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=auto';
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const json = await res.json();
  const c = json.current;
  if (typeof c?.temperature_2m !== 'number') throw new Error('weather payload');
  const isDay = c.is_day === 1;
  return {
    temperature: Math.round(c.temperature_2m),
    feelsLike: Math.round(c.apparent_temperature),
    code: c.weather_code,
    isDay,
    observedAt: new Date().toISOString(),
    ...describe(c.weather_code, isDay),
  };
}
