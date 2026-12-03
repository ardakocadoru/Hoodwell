import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { AppError } from '../types';
import { en } from './en';
import { tr, type Dict, type ErrorKey } from './tr';

export type Lang = 'tr' | 'en';
export type { Dict, ErrorKey };

const DICTS: Record<Lang, Dict> = { tr, en };
const KEY = 'hoodwell.lang.v1';

// Kullanıcı seçmediyse cihaz dili: Türkçe cihazda Türkçe, diğerlerinde İngilizce.
const deviceLang = (): Lang => (getLocales()[0]?.languageCode === 'tr' ? 'tr' : 'en');

type LangState = {
  lang: Lang;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setLang: (lang: Lang) => void;
};

export const useLang = create<LangState>((set) => ({
  lang: deviceLang(),
  hydrated: false,
  async hydrate() {
    const saved = await AsyncStorage.getItem(KEY).catch(() => null);
    set({ hydrated: true, ...(saved === 'tr' || saved === 'en' ? { lang: saved } : {}) });
  },
  setLang(lang) {
    set({ lang });
    AsyncStorage.setItem(KEY, lang).catch(() => {});
  },
}));

/** Ekranlar için: dil değişince bileşen yeniden çizilir. */
export const useT = () => DICTS[useLang((s) => s.lang)];

/** Bileşen dışı yardımcılar için (tarih biçimleri vb.). */
export const getT = (lang: Lang = useLang.getState().lang) => DICTS[lang];

export const LANGS: { id: Lang; name: string }[] = [
  { id: 'tr', name: tr.langName },
  { id: 'en', name: en.langName },
];

/** Yakalanan hatayı kullanıcının dilinde gösterilecek metne çevirir. */
export function errorText(e: unknown, t: Dict, fallback: ErrorKey = 'unknown') {
  return e instanceof AppError ? t.errors[e.key] : t.errors[fallback];
}

/**
 * Sunucu yetkili etiketini "Problem Yönetimi · Selin" biçiminde saklar;
 * ön eki kullanıcının diline çevirip adı korur.
 */
export function staffLabel(raw: string | null, t: Dict) {
  if (!raw) return t.problem.staffReply;
  const [prefix, name] = raw.split(' · ');
  const role = prefix === 'Kontrol' ? t.roles.problem_reviewer : t.roles.problem_manager;
  return name ? `${role} · ${name}` : role;
}
