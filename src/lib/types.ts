import type { ErrorKey } from './i18n/tr';
import type { NeighbourhoodId } from './neighbourhoods.data';
import type { OutageArea } from './outageArea';

export type ProblemStatus = 'open' | 'in_review' | 'resolved';
export type ProblemCategory =
  | 'road'
  | 'lighting'
  | 'waste'
  | 'water'
  | 'park'
  | 'traffic'
  | 'noise'
  | 'other';
export type OutageType = 'water' | 'power';
export type StaffRole = 'outage_manager' | 'problem_manager' | 'problem_reviewer';

export type StaffGrant = { role: StaffRole; neighbourhoodId: NeighbourhoodId };
export type StaffRoleAssignment = StaffGrant & { userId: string; email: string; fullName: string | null };
export type StaffRoleInput = StaffGrant & { email: string; grant: boolean };

export type Profile = {
  id: string;
  fullName: string;
  email: string;
  neighbourhoodId: NeighbourhoodId;
  grants: StaffGrant[];
  /** TR-05: temel (e-posta ile kayıt) ya da e-Devlet ile doğrulanmış. */
  identityTier: 'basic' | 'verified';
};

export type SignUpInput = { email: string; password: string; fullName: string; neighbourhoodId: NeighbourhoodId };

export type ProblemUpdate = {
  id: string;
  status: ProblemStatus;
  note: string | null;
  actorLabel: string;
  createdAt: string;
};

export type Problem = {
  id: string;
  /** Oturumdaki kullanıcının bildirimi mi. Bildirimi kimin yaptığı istemciye hiç gönderilmez. */
  mine: boolean;
  neighbourhoodId: NeighbourhoodId;
  category: ProblemCategory;
  description: string;
  lat: number;
  lng: number;
  status: ProblemStatus;
  response: string | null;
  responderLabel: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  /** Onaylanan çözümün fotoğrafı ("resolution-evidence" alanında). Onaydan önce hep boştur. */
  resolutionPhotoPath: string | null;
  /**
   * Mükerrer kayıtta grubun başındaki bildirim (TR-02). Grubun başı ve tekil kayıtlar için null.
   * Haritada grup tek iğneyle ve "X kişi bildirdi" bilgisiyle gösterilir.
   */
  duplicateOf: string | null;
};

export type NearbyProblem = Pick<Problem, 'id' | 'category' | 'description' | 'createdAt'>;

export type Outage = {
  id: string;
  type: OutageType;
  neighbourhoodId: NeighbourhoodId;
  description: string;
  startsAt: string;
  endsAt: string | null;
  /** Gerçekleşen bitiş (kesinti kapatıldığında). Planlanan bitiş endsAt'tir. */
  closedAt: string | null;
  /** Etkilenen bölge (sözleşme bölüm 9). Boşsa kesinti mahallenin tamamını kapsar. */
  area: OutageArea | null;
  createdAt: string;
  updatedAt: string;
};

export type ResolutionStatus = 'pending' | 'approved' | 'rejected';

/** Görevlinin onaya gönderdiği çözüm. Yalnızca ilgili mahallenin problem personeline görünür. */
export type Resolution = {
  id: string;
  problemId: string;
  neighbourhoodId: NeighbourhoodId;
  /** Oturumdaki kullanıcı mı gönderdi (kendi çözümünü değerlendiremez). */
  submittedByMe: boolean;
  submitterLabel: string;
  note: string;
  photoPath: string | null;
  noPhotoReason: string | null;
  status: ResolutionStatus;
  reviewerLabel: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type PhotoBucket = 'problem-evidence' | 'resolution-evidence';

export type Photo = {
  id: string;
  path: string;
  /** Süreli imzalı bağlantı (60 dk). Ekranda tutulmaz, gerektiğinde yeniden alınır. */
  url: string;
  createdAt: string;
};

/**
 * Cihazda işlenmiş fotoğraf: yüz ve plakalar maskelenmiş, uzun kenar en fazla 1080 px, EXIF temizlenmiş JPEG.
 * Maskelenmemiş görüntü bu katmana hiç verilmez (HW-PM-003 F-03).
 */
export type ProcessedImage = { uri: string };

export type ResolutionInput = {
  problemId: string;
  note: string;
  photo: ProcessedImage | null;
  noPhotoReason: string | null;
};

export type MuhtarStatus = 'answered' | 'out_of_scope' | 'no_source' | 'needs_muhtar' | 'blocked' | 'unavailable';

/** Muhtar asistanının yanıtı (sözleşme bölüm 8). `answer` sunucuda kullanıcının diline göre üretilir. */
export type MuhtarAnswer = {
  status: MuhtarStatus;
  answer: string;
  sources: { title: string; institution: string; url: string | null; checkedAt: string }[];
  /** needs_muhtar ise muhtara iletilen talebin kimliği. */
  inquiryId: string | null;
};

export type NewProblem = {
  category: ProblemCategory;
  description: string;
  lat: number;
  lng: number;
};

export type OutageInput = {
  type: OutageType;
  neighbourhoodId: NeighbourhoodId;
  description: string;
  startsAt: string;
  endsAt: string | null;
  /** Boş bırakılırsa mahallenin tamamı. */
  area?: OutageArea | null;
};

/** Kullanıcıya gösterilebilir hata. Metni, ekranda kullanıcının diline göre `key` ile çözülür. */
export class AppError extends Error {
  readonly key: ErrorKey;
  readonly code: 'auth' | 'forbidden' | 'validation' | 'not_found' | 'network' | 'unknown';

  constructor(key: ErrorKey, code: AppError['code'] = 'unknown') {
    super(key);
    this.key = key;
    this.code = code;
  }
}
