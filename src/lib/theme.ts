import { Platform } from 'react-native';

// Marka paleti pitch deck ile birebir: turuncu #EE5A24, mürekkep #141412, kâğıt #F5F4F1.
export const colors = {
  brand: '#EE5A24',
  brandDeep: '#C94413',
  brandSoft: '#FDE9DF',
  neighbour: '#4F5BD5',
  neighbourSoft: '#E6E8FB',

  ink: '#141412',
  inkSoft: '#4A4741',
  inkMuted: '#8A867E',
  line: '#E4E1DA',
  paper: '#F5F4F1',
  card: '#FFFFFF',
  night: '#0E0F12',

  open: '#E5352B',
  openSoft: '#FDE4E2',
  review: '#E89B0C',
  reviewSoft: '#FDF1D8',
  resolved: '#1E9E5A',
  resolvedSoft: '#DDF4E7',

  water: '#2D7FF9',
  waterSoft: '#E1EDFF',
  power: '#F2B200',
  powerSoft: '#FFF4CC',

  white: '#FFFFFF',
  scrim: 'rgba(20,20,18,0.45)',
} as const;

export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  displayBold: 'BricolageGrotesque_700Bold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  body: 'Geist_400Regular',
  bodyMedium: 'Geist_500Medium',
  bodySemi: 'Geist_600SemiBold',
  bodyBold: 'Geist_700Bold',
} as const;

export const radius = { xs: 8, sm: 12, md: 16, lg: 22, xl: 28, pill: 999 } as const;

export const space = (n: number) => n * 4;

export const shadow = {
  float: Platform.select({
    ios: {
      shadowColor: '#141412',
      shadowOpacity: 0.16,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
    },
    default: { elevation: 8 },
  }),
  pin: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOpacity: 0.28,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
    },
    default: { elevation: 6 },
  }),
};
