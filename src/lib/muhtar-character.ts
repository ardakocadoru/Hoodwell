import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type MuhtarCharacter = 'female' | 'male';

export const MUHTAR_CHARACTERS: readonly MuhtarCharacter[] = ['female', 'male'];

const KEY = 'hoodwell.muhtar-character.v1';

type MuhtarCharacterState = {
  character: MuhtarCharacter;
  hydrate: () => Promise<void>;
  setCharacter: (character: MuhtarCharacter) => void;
};

/** Muhtar'ın görünümü. Varsayılan kadın; seçim cihazda saklanır ve her ekranda geçerlidir. */
export const useMuhtarCharacter = create<MuhtarCharacterState>((set) => ({
  character: 'female',
  async hydrate() {
    const saved = await AsyncStorage.getItem(KEY).catch(() => null);
    if (saved === 'female' || saved === 'male') set({ character: saved });
  },
  setCharacter(character) {
    set({ character });
    AsyncStorage.setItem(KEY, character).catch(() => {});
  },
}));
