import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Supabase oturumu (erişim + yenileme anahtarı) iOS Keychain / Android Keystore'da saklanır.
// SecureStore değer başına ~2 KB sınırı koyduğu için uzun değerler parçalara bölünür.

const CHUNK = 1800;
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

// SecureStore anahtarlarında yalnızca harf, rakam, ".", "-", "_" kullanılabilir.
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');
const countKey = (key: string) => `${safe(key)}.n`;
const partKey = (key: string, i: number) => `${safe(key)}.${i}`;

async function removeParts(key: string) {
  const n = Number(await SecureStore.getItemAsync(countKey(key), options)) || 0;
  await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.deleteItemAsync(partKey(key, i), options)));
  await SecureStore.deleteItemAsync(countKey(key), options);
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = Number(await SecureStore.getItemAsync(countKey(key), options)) || 0;
    if (n === 0) {
      // Önceki sürümün AsyncStorage'da bıraktığı oturumu bir kez taşı ve sil.
      const legacy = await AsyncStorage.getItem(key);
      if (legacy) {
        await secureStorage.setItem(key, legacy);
        await AsyncStorage.removeItem(key);
      }
      return legacy;
    }
    const parts = await Promise.all(
      Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(partKey(key, i), options)),
    );
    return parts.some((p) => p == null) ? null : parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    await removeParts(key);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(partKey(key, i), p, options)));
    await SecureStore.setItemAsync(countKey(key), String(parts.length), options);
  },

  async removeItem(key: string): Promise<void> {
    await removeParts(key);
    await AsyncStorage.removeItem(key);
  },
};
