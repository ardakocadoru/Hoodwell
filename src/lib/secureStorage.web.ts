// Tarayıcı sürümü (canlı demo). Keychain yok; oturum sekme kapanınca biten sessionStorage'da tutulur,
// böylece ortak bir bilgisayarda deneyen kişinin oturumu açık kalmaz.

function store(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    return store()?.getItem(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    store()?.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    store()?.removeItem(key);
  },
};
