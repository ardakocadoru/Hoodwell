import type { SFSymbol } from 'expo-symbols';
import { colors } from './theme';
import type { OutageType, ProblemCategory, ProblemStatus, StaffRole } from './types';

type CategoryMeta = { label: string; hint: string; glyph: string; sf: SFSymbol };

export const CATEGORIES: Record<ProblemCategory, CategoryMeta> = {
  road: { label: 'Yol & kaldırım', hint: 'Çukur, kırık kaldırım taşı', glyph: '🚧', sf: 'road.lanes' },
  lighting: { label: 'Aydınlatma', hint: 'Yanmayan sokak lambası', glyph: '💡', sf: 'lightbulb.fill' },
  waste: { label: 'Çöp & temizlik', hint: 'Taşan konteyner, moloz', glyph: '🗑️', sf: 'trash.fill' },
  water: { label: 'Su & kanal', hint: 'Patlak boru, rögar', glyph: '💧', sf: 'drop.fill' },
  park: { label: 'Park & yeşil alan', hint: 'Kırık bank, oyun alanı', glyph: '🌳', sf: 'tree.fill' },
  traffic: { label: 'Trafik & işaret', hint: 'Bozuk tabela, sinyal', glyph: '🚦', sf: 'light.beacon.max.fill' },
  noise: { label: 'Gürültü', hint: 'Sürekli rahatsızlık', glyph: '🔊', sf: 'speaker.wave.3.fill' },
  other: { label: 'Diğer', hint: 'Başka bir sorun', glyph: '📍', sf: 'mappin' },
};

export const CATEGORY_ORDER: ProblemCategory[] = [
  'road',
  'lighting',
  'waste',
  'water',
  'park',
  'traffic',
  'noise',
  'other',
];

export const STATUS: Record<ProblemStatus, { label: string; color: string; soft: string }> = {
  open: { label: 'Açık', color: colors.open, soft: colors.openSoft },
  in_review: { label: 'İncelemede', color: colors.review, soft: colors.reviewSoft },
  resolved: { label: 'Çözüldü', color: colors.resolved, soft: colors.resolvedSoft },
};

export const OUTAGE: Record<OutageType, { label: string; color: string; soft: string; sf: SFSymbol; glyph: string }> = {
  water: { label: 'Su kesintisi', color: colors.water, soft: colors.waterSoft, sf: 'drop.fill', glyph: '💧' },
  power: { label: 'Elektrik kesintisi', color: colors.power, soft: colors.powerSoft, sf: 'bolt.fill', glyph: '⚡' },
};

export const ROLE_LABEL: Record<StaffRole, string> = {
  outage_manager: 'Kesinti yönetimi',
  problem_manager: 'Problem yönetimi',
};
