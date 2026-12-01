import type { NeighbourhoodId } from './neighbourhoods.data';
import type { OutageType, ProblemCategory, ProblemStatus } from './types';

// Demo başlangıç verisi. Zamanlar "şimdiden kaç saat önce" olarak tutulur ki demo günü taze görünsün.
// Yalnızca `import type` kullanır: scripts/seed-demo.ts bunu Node ile doğrudan çalıştırır.

export type SeedProblem = {
  reporter: string;
  category: ProblemCategory;
  description: string;
  lat: number;
  lng: number;
  hoursAgo: number;
  history: { status: ProblemStatus; note: string | null; hoursAgo: number }[];
  /** Problem yöneticisinin gönderdiği, kontrol yetkilisinin onayını bekleyen çözüm. */
  pendingResolution?: { note: string; noPhotoReason: string; hoursAgo: number };
};

export type SeedOutage = {
  type: OutageType;
  neighbourhoodId: NeighbourhoodId;
  description: string;
  startsInHours: number;
  durationHours: number | null;
};

const RESIDENT = 'sakin@hoodwell.test';
const NEIGHBOUR = 'emirgan@hoodwell.test';

export const SEED_PROBLEMS: SeedProblem[] = [
  {
    reporter: NEIGHBOUR,
    category: 'road',
    description:
      'İstinye Caddesi’nde eczanenin önündeki kaldırımda derin bir çukur var. Akşamları fark edilmiyor, bu hafta iki kişi tökezledi.',
    lat: 41.1145,
    lng: 29.0525,
    hoursAgo: 52,
    history: [],
  },
  {
    reporter: NEIGHBOUR,
    category: 'lighting',
    description: 'Çocuk parkı girişindeki iki sokak lambası bir haftadır yanmıyor; park akşam tamamen karanlık kalıyor.',
    lat: 41.1166,
    lng: 29.0572,
    hoursAgo: 96,
    history: [{ status: 'in_review', note: 'Arıza kaydı açıldı, aydınlatma ekibine yönlendirildi.', hoursAgo: 20 }],
    pendingResolution: {
      note: 'İki armatür değiştirildi; lambalar akşam yeniden yanıyor.',
      noPhotoReason: 'Onarım gündüz yapıldı, lambaların yandığı gece kontrolünde görülecek.',
      hoursAgo: 3,
    },
  },
  {
    reporter: RESIDENT,
    category: 'waste',
    description: 'Cami arkasındaki çöp konteyneri her sabah taşıyor, çöpler sokağa dağılıyor.',
    lat: 41.1153,
    lng: 29.0534,
    hoursAgo: 140,
    history: [
      { status: 'in_review', note: 'Toplama saatleri kontrol ediliyor.', hoursAgo: 30 },
      { status: 'resolved', note: 'Noktaya ikinci konteyner eklendi, toplama sabah 07:00’ye alındı.', hoursAgo: 5 },
    ],
  },
  {
    reporter: NEIGHBOUR,
    category: 'road',
    description: 'Yokuşa çıkan merdivenin demir korkuluğu kopmuş; yaşlılar tutunacak yer bulamıyor.',
    lat: 41.1129,
    lng: 29.051,
    hoursAgo: 7,
    history: [],
  },
  {
    reporter: NEIGHBOUR,
    category: 'park',
    description: 'Emirgan korusunun alt girişindeki oturma bankının tahtaları kırık, çivileri dışarıda.',
    lat: 41.1036,
    lng: 29.0541,
    hoursAgo: 30,
    history: [],
  },
  {
    reporter: NEIGHBOUR,
    category: 'lighting',
    description: 'Vapur iskelesine inen merdivenin aydınlatması yanmıyor.',
    lat: 41.1057,
    lng: 29.0558,
    hoursAgo: 12,
    history: [],
  },
  {
    reporter: RESIDENT,
    category: 'traffic',
    description: 'Okul önündeki yaya geçidinin çizgileri tamamen silinmiş, sabahları sürücüler yavaşlamıyor.',
    lat: 41.1121,
    lng: 29.0336,
    hoursAgo: 75,
    history: [{ status: 'in_review', note: 'Yol çizgi ekibinin programına alındı.', hoursAgo: 40 }],
  },
  {
    reporter: NEIGHBOUR,
    category: 'water',
    description: 'Yolun ortasındaki rögar kapağı yerinden oynamış; araçlar geçerken yüksek ses çıkarıyor.',
    lat: 41.1062,
    lng: 29.0402,
    hoursAgo: 18,
    history: [],
  },
];

export const SEED_OUTAGES: SeedOutage[] = [
  {
    type: 'water',
    neighbourhoodId: 'emirgan',
    description: 'Ana hat bakım çalışması nedeniyle Emirgan’ın sahil kesiminde su verilemeyecek.',
    startsInHours: -2,
    durationHours: 6,
  },
];
