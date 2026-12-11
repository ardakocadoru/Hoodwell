import type {
  MuhtarAnswer,
  NearbyProblem,
  NewProblem,
  Outage,
  OutageInput,
  Photo,
  Problem,
  ProblemStatus,
  ProblemUpdate,
  ProcessedImage,
  Profile,
  Resolution,
  ResolutionInput,
  SignUpInput,
  StaffRoleAssignment,
  StaffRoleInput,
} from '../types';

export type ChangeTopic = 'problems' | 'outages' | 'resolutions';

export type ProblemSyncOperation = { id: string; userId: string };

export interface Backend {
  readonly kind: 'supabase' | 'local';
  /** Sunucuda henüz bulunmayabilecek Faz 2 özellikleri. */
  readonly features: { outageArea: boolean };

  restoreSession(): Promise<Profile | null>;
  signIn(email: string, password: string): Promise<Profile>;
  /** Yalnızca bu cihazdaki oturumu kapatır; aynı hesabın diğer cihazları etkilenmez. */
  signOut(): Promise<void>;
  /** Oturum kullanıcı çıkış yapmadan bittiğinde (yenilenemediğinde ya da sunucuda kapatıldığında) çağrılır. */
  onSessionLost(listener: () => void): () => void;
  /**
   * Temel seviyede hesap açar. E-posta doğrulaması açıksa null döner (kullanıcı e-postadaki bağlantıya tıklamalı).
   * Açık kayıt Supabase panelinde kapalıyken `signupDisabled` hatası verir.
   */
  signUp(input: SignUpInput): Promise<Profile | null>;

  listProblems(): Promise<Problem[]>;
  listProblemUpdates(problemId: string): Promise<ProblemUpdate[]>;
  createProblem(input: NewProblem, operation?: ProblemSyncOperation): Promise<Problem>;
  /** Açık ⇄ İncelemede. Çözüldü durumu yalnızca reviewResolution ile oluşur. */
  updateProblemStatus(problemId: string, status: Exclude<ProblemStatus, 'resolved'>, note: string | null, operation?: ProblemSyncOperation): Promise<Problem>;
  nearbyOpenProblems(lat: number, lng: number, radiusM: number): Promise<NearbyProblem[]>;
  /** Yalnızca bildirimi açan kişi, yalnızca Açık durumdayken. Kayıt silinmez, listelerden kalkar. */
  cancelProblem(problemId: string): Promise<void>;
  /** Problem yöneticisi, yanlışlıkla gruplanan kaydı gruptan ayırır; kayıt bir daha otomatik gruplanmaz (RSK-04). */
  splitDuplicate(problemId: string): Promise<Problem>;

  /** Problem fotoğrafları (en fazla 3). Bağlantılar süreli imzalıdır. */
  listProblemPhotos(problemId: string): Promise<Photo[]>;
  addProblemPhoto(problemId: string, image: ProcessedImage, operation?: ProblemSyncOperation): Promise<Photo>;

  /** Personel olmayan kullanıcı için boş liste döner. */
  listResolutions(): Promise<Resolution[]>;
  submitResolution(input: ResolutionInput): Promise<Resolution>;
  reviewResolution(resolutionId: string, approve: boolean, note: string | null): Promise<Resolution>;
  /** Onaylanmış çözüm ya da yetkili olunan bekleyen çözüm fotoğrafı için süreli bağlantı. */
  resolutionPhotoUrl(path: string): Promise<string>;

  /** Yalnızca kullanıcının görmeye yetkili olduğu kesintiler döner. */
  listOutages(): Promise<Outage[]>;
  createOutage(input: OutageInput): Promise<Outage>;
  updateOutage(id: string, input: OutageInput): Promise<Outage>;
  /** Gerçekleşen bitişi şimdi olarak kaydeder. */
  closeOutage(id: string): Promise<Outage>;
  /** Hatalı kayıt içindir; arayüz önce onay ister. */
  deleteOutage(id: string): Promise<void>;

  /** Muhtar asistanına soru sorar. Her soru bağımsızdır; sohbet geçmişi gönderilmez. */
  askMuhtar(question: string, locale: 'tr' | 'en'): Promise<MuhtarAnswer>;

  /**
   * Cihazın Expo push token'ını kaydeder (her açılışta çağrılabilir); bildirim dili `locale`'e göre seçilir.
   * Çıkışta unregisterPushToken çağrılmalı. Yerel demoda bildirim gönderilmez.
   */
  registerPushToken(token: string, platform: 'ios' | 'android', locale: 'tr' | 'en'): Promise<void>;
  unregisterPushToken(token: string): Promise<void>;

  listStaffRoles(): Promise<StaffRoleAssignment[]>;
  setStaffRole(input: StaffRoleInput): Promise<void>;

  subscribe(onChange: (topic: ChangeTopic) => void): () => void;

  /** Yalnızca yerel demo: prova sonrası veriyi başlangıç durumuna döndürür. */
  resetDemoData?(): Promise<void>;
}
