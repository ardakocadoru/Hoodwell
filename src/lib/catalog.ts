import type { SFSymbol } from 'expo-symbols';
import { colors } from './theme';
import type { OutageType, ProblemCategory, ProblemStatus } from './types';

// Etiketler i18n sözlüklerinde (t.categories, t.status, t.outage); burada yalnızca görünüm.

export const CATEGORIES: Record<ProblemCategory, { sf: SFSymbol; tint: string }> = {
  road: { sf: 'cone.fill', tint: '#E8590C' },
  lighting: { sf: 'lightbulb.fill', tint: '#E8A100' },
  waste: { sf: 'trash.fill', tint: '#0CA678' },
  water: { sf: 'drop.fill', tint: '#1C7ED6' },
  park: { sf: 'tree.fill', tint: '#2F9E44' },
  traffic: { sf: 'signpost.right.fill', tint: '#E03131' },
  noise: { sf: 'speaker.wave.3.fill', tint: '#7048E8' },
  other: { sf: 'ellipsis.circle.fill', tint: '#495057' },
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

export const STATUS: Record<ProblemStatus, { color: string; soft: string }> = {
  open: { color: colors.open, soft: colors.openSoft },
  in_review: { color: colors.review, soft: colors.reviewSoft },
  resolved: { color: colors.resolved, soft: colors.resolvedSoft },
};

export const OUTAGE: Record<OutageType, { color: string; soft: string; sf: SFSymbol }> = {
  water: { color: colors.water, soft: colors.waterSoft, sf: 'drop.fill' },
  power: { color: colors.power, soft: colors.powerSoft, sf: 'bolt.fill' },
};
