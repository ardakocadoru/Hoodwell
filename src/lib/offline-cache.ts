import AsyncStorage from '@react-native-async-storage/async-storage';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { backend } from './backend';
import { config } from './config';
import { AppError } from './types';

const client = new QueryClient();
const prefix = (userId: string) => ['hoodwell', config.supabaseUrl ?? 'demo', userId] as const;
const diskKey = (userId: string, name: string) => `@hoodwell/read-cache/1/${prefix(userId).join('/')}/${name}`;

export async function readWithOfflineCache<T>(
  userId: string,
  name: 'problems' | 'outages',
  read: () => Promise<T>,
  isCurrent: () => boolean,
): Promise<T> {
  if (backend.kind === 'local') return read();

  const queryKey = [...prefix(userId), name];
  let cached = client.getQueryData<T>(queryKey);
  if (cached === undefined) {
    try {
      const json = await AsyncStorage.getItem(diskKey(userId, name));
      if (json && isCurrent()) cached = client.setQueryData<T>(queryKey, JSON.parse(json) as T);
    } catch {
      // Cached data is optional. An unreadable copy should not stop the network request.
    }
  }

  if (!onlineManager.isOnline()) {
    if (cached !== undefined) return cached;
    throw new AppError('network', 'network');
  }
  try {
    const fresh = await client.fetchQuery({ queryKey, queryFn: read, staleTime: 0, retry: false, networkMode: 'always' });
    if (isCurrent()) await AsyncStorage.setItem(diskKey(userId, name), JSON.stringify(fresh)).catch(() => undefined);
    return fresh;
  } catch (e) {
    if (cached !== undefined && e instanceof AppError && e.code === 'network') return cached;
    throw e;
  }
}

export async function clearOfflineCache(userId: string) {
  if (backend.kind === 'local') return;
  const queryKey = prefix(userId);
  await client.cancelQueries({ queryKey });
  client.removeQueries({ queryKey });
  await AsyncStorage.multiRemove([diskKey(userId, 'problems'), diskKey(userId, 'outages')]);
}
