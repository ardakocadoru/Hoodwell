import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { backend } from './backend';
import type { Lang } from './i18n';
import { secureStorage } from './secureStorage';

const configuredProject = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
const projectId = typeof configuredProject === 'string' && configuredProject ? configuredProject : null;
const platform = Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null;

export const pushSupported = Boolean(projectId && platform && backend.kind === 'supabase');

const preferenceKey = (userId: string) => `hoodwell.push.${projectId}.${userId}`;
type Preference = { enabled: boolean; token?: string; registered?: boolean };
export type PushState = 'off' | 'on' | 'blocked';

function readPreference(userId: string): Promise<Preference> {
  return secureStorage.getItem(preferenceKey(userId))
    .then((raw) => raw ? JSON.parse(raw) as Preference : { enabled: false });
}

function savePreference(userId: string, value: Preference) {
  return secureStorage.setItem(preferenceKey(userId), JSON.stringify(value));
}

async function allowsPush() {
  const permission = await Notifications.getPermissionsAsync();
  return {
    allowed: permission.granted || permission.ios?.status === IosAuthorizationStatus.PROVISIONAL,
    canAsk: permission.canAskAgain,
  };
}

const closing = new Set<string>();
const jobs = new Map<string, Promise<unknown>>();
function serialize<T>(userId: string, action: () => Promise<T>): Promise<T> {
  const result = (jobs.get(userId) ?? Promise.resolve()).then(action);
  const done = result.catch(() => undefined).finally(() => {
    if (jobs.get(userId) === done) jobs.delete(userId);
  });
  jobs.set(userId, done);
  return result;
}

export async function readPushState(userId: string): Promise<PushState> {
  const preference = await readPreference(userId);
  const permission = await allowsPush();
  if (permission.allowed) return preference.registered ? 'on' : 'off';
  return permission.canAsk ? 'off' : 'blocked';
}

function register(
  userId: string, lang: Lang, current: () => boolean, prompt = false, nativeToken?: Notifications.DevicePushToken,
) {
  return serialize(userId, async (): Promise<PushState> => {
    if (!platform || !projectId || !pushSupported || !current() || closing.has(userId)) return 'off';
    const preference = await readPreference(userId);
    if (!prompt && !preference.enabled) return 'off';
    if (platform === 'android') {
      await Notifications.setNotificationChannelAsync('hoodwell', {
        name: lang === 'tr' ? 'Hoodwell bildirimleri' : 'Hoodwell updates',
        importance: AndroidImportance.DEFAULT,
      });
    }
    let permission = await allowsPush();
    if (prompt && !permission.allowed && permission.canAsk) {
      await Notifications.requestPermissionsAsync();
      permission = await allowsPush();
    }
    if (!permission.allowed) {
      if (preference.token && current() && !closing.has(userId)) {
        await backend.unregisterPushToken(preference.token);
        await savePreference(userId, { enabled: preference.enabled });
      }
      return permission.canAsk ? 'off' : 'blocked';
    }
    if (!current() || closing.has(userId)) return 'off';

    if (prompt && !preference.enabled) await savePreference(userId, { ...preference, enabled: true });
    const token = (await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken: nativeToken })).data;
    if (!current() || closing.has(userId)) return 'off';
    if (preference.token && preference.token !== token) await backend.unregisterPushToken(preference.token);
    await savePreference(userId, { enabled: true, token });
    if (!current() || closing.has(userId)) return 'off';
    await backend.registerPushToken(token, platform, lang);
    await savePreference(userId, { enabled: true, token, registered: true });
    return 'on';
  });
}

export function enablePush(userId: string, lang: Lang, current: () => boolean) {
  return register(userId, lang, current, true);
}

export function startPushRegistration(userId: string, lang: Lang, current: () => boolean) {
  closing.delete(userId);
  const sync = (token?: Notifications.DevicePushToken) => {
    void register(userId, lang, current, false, token).catch(() => undefined);
  };
  sync();
  const tokenListener = Notifications.addPushTokenListener(sync);
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') sync();
  });
  return () => {
    tokenListener.remove();
    appState.remove();
  };
}

export async function unregisterPushForSignOut(userId: string) {
  if (!pushSupported) return;
  closing.add(userId);
  await serialize(userId, async () => {
    const { token, enabled } = await readPreference(userId);
    if (!token) return;
    try {
      await backend.unregisterPushToken(token);
      await savePreference(userId, { enabled });
    } catch {
      // If the server is unreachable, also try to invalidate the local native registration.
      await Notifications.unregisterForNotificationsAsync().catch(() => undefined);
    }
  }).catch(() => undefined);
}
