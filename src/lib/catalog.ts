import type { SFSymbol } from 'expo-symbols';
import { colors } from './theme';
import type { OutageType, ProblemCategory, ProblemStatus, StaffRole } from './types';

type CategoryMeta = { label: string; hint: string; sf: SFSymbol; tint: string };

export const CATEGORIES: Record<ProblemCategory, CategoryMeta> = {
  road: { label: 'Yol & kaldırım', hint: 'Çukur, kırık kaldırım taşı', sf: 'cone.fill', tint: '#E8590C' },
  lighting: { label: 'Aydınlatma', hint: 'Yanmayan sokak lambası', sf: 'lightbulb.fill', tint: '#E8A100' },
  waste: { label: 'Çöp & temizlik', hint: 'Taşan konteyner, moloz', sf: 'trash.fill', tint: '#0CA678' },
  water: { label: 'Su & kanal', hint: 'Patlak boru, rögar', sf: 'drop.fill', tint: '#1C7ED6' },
  park: { label: 'Park & yeşil alan', hint: 'Kırık bank, oyun alanı', sf: 'tree.fill', tint: '#2F9E44' },
  traffic: { label: 'Trafik & işaret', hint: 'Bozuk tabela, silinmiş çizgi', sf: 'signpost.right.fill', tint: '#E03131' },
  noise: { label: 'Gürültü', hint: 'Sürekli rahatsızlık', sf: 'speaker.wave.3.fill', tint: '#7048E8' },
  other: { label: 'Diğer', hint: 'Başka bir sorun', sf: 'ellipsis.circle.fill', tint: '#495057' },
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

export const OUTAGE: Record<OutageType, { label: string; color: string; soft: string; sf: SFSymbol }> = {
  water: { label: 'Su kesintisi', color: colors.water, soft: colors.waterSoft, sf: 'drop.fill' },
  power: { label: 'Elektrik kesintisi', color: colors.power, soft: colors.powerSoft, sf: 'bolt.fill' },
};

export const ROLE_LABEL: Record<StaffRole, string> = {
  outage_manager: 'Kesinti yönetimi',
  problem_manager: 'Problem yönetimi',
};
