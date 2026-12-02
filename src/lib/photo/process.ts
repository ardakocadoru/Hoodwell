import {
  ClipOp,
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
  TileMode,
  type SkImage,
} from '@shopify/react-native-skia';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { detect, isDetectorAvailable } from '../../../modules/privacy-detector';
import { PHOTO_RULES } from '../photos';
import { AppError, type ProcessedImage } from '../types';
import { uid } from '../uid';
import { hasIdentifyingMetadata } from './jpeg';
import { fitWithin, regionsFromDetection, type MaskRegion } from './regions';

// Fotoğraf hattı (HW-PM-003 F-01…F-05, TR-04):
//   1. preparePhoto: uzun kenar ≤ 1080 px olacak şekilde decode edilirken küçültülür (eski telefonlarda
//      tam boy görüntü belleğe alınmaz), yüz ve plaka/numara cihazda tespit edilir.
//   2. Kullanıcı son görüntüyü önizlemede görür, kaçan alanları elle maskeler (F-04).
//   3. finalizePhoto: maskeler Skia ile görüntüye işlenir, JPEG 0.75 ile kodlanır, 450 KB'ı aşarsa kalite düşürülür.
//      Kodlayıcı EXIF/konum yazmaz; yine de dosya yazılmadan önce denetlenir.
// Maskelenmemiş ara dosya yalnızca uygulamanın önbellek klasöründe durur ve iş bitince silinir;
// backend katmanına yalnızca finalizePhoto çıktısı verilir.

export type PhotoDraft = {
  /** Küçültülmüş ama MASKELENMEMİŞ ara görüntü. Cihazdan çıkmaz, ekranda yalnızca maskeli hali gösterilir. */
  workingUri: string;
  width: number;
  height: number;
  /** Otomatik tespit edilen bölgeler. Kullanıcı bunları kaldıramaz, yalnızca ekleme yapabilir. */
  autoRegions: MaskRegion[];
};

export type FinalPhoto = ProcessedImage & { width: number; height: number; bytes: number };

const WORK_DIR = 'hoodwell-photo-work';
const OUT_DIR = 'hoodwell-photos';

function dir(name: string) {
  const d = new Directory(Paths.cache, name);
  d.create({ intermediates: true, idempotent: true });
  return d;
}

export function deleteFile(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Silinemeyen önbellek dosyasını sistem zaten temizler.
  }
}

/** Ekran kapanırken yarım kalan maskelenmemiş ara dosyaları siler. */
export function purgeWorkingFiles() {
  // Seçicinin önbelleğe kopyaladığı orijinaller (EXIF ve konum içerebilir) de bu sırada silinir.
  for (const name of [WORK_DIR, 'ImagePicker']) {
    try {
      const d = new Directory(Paths.cache, name);
      if (d.exists) d.delete();
    } catch (e) {
      if (__DEV__) console.warn('[photo] purge failed', name, e);
    }
  }
}

/**
 * Seçilen ya da çekilen fotoğrafı küçültür ve hassas alanları tespit eder.
 * Kaynak dosya silinmez: işleme başarısız olursa kullanıcı aynı fotoğrafla yeniden deneyebilir (F-05).
 * Çağıran, işi bitince releaseSource ile siler.
 */
export async function preparePhoto(source: { uri: string; width?: number; height?: number }): Promise<PhotoDraft> {
  if (!isDetectorAvailable) throw new AppError('photoDetectorMissing', 'unknown');
  let workingUri: string | null = null;
  try {
    // Seçicinin verdiği boyut bilinirse decode sırasında küçültülür; bilinmiyorsa uzun kenar sınırı her iki yöne uygulanır.
    const target =
      source.width && source.height ? fitWithin(source.width, source.height, PHOTO_RULES.maxEdge) : null;
    const loadOptions = target
      ? { maxWidth: target.width, maxHeight: target.height }
      : { maxWidth: PHOTO_RULES.maxEdge, maxHeight: PHOTO_RULES.maxEdge };
    let ref = await ImageManipulator.manipulate(source.uri, loadOptions).renderAsync();
    const fit = fitWithin(ref.width, ref.height, PHOTO_RULES.maxEdge);
    if (fit.scale < 1) {
      ref = await ImageManipulator.manipulate(ref).resize({ width: fit.width, height: fit.height }).renderAsync();
    }
    const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
    const work = new File(dir(WORK_DIR), `${uid()}.jpg`);
    new File(saved.uri).moveSync(work);
    workingUri = work.uri;

    const detection = await detect(workingUri);
    return {
      workingUri,
      width: saved.width,
      height: saved.height,
      autoRegions: regionsFromDetection(detection),
    };
  } catch (e) {
    deleteFile(workingUri);
    if (e instanceof AppError) throw e;
    if (__DEV__) console.warn('[photo] prepare failed', e);
    throw new AppError('photoProcessFailed', 'unknown');
  }
}

/** Seçicinin önbelleğe kopyaladığı orijinali (EXIF ve konum içerebilir) siler. Galerideki asıl fotoğrafa dokunmaz. */
export function releaseSource(uri: string | null | undefined) {
  if (uri && uri.startsWith(Paths.cache.uri)) deleteFile(uri);
}

export async function loadSkImage(uri: string): Promise<SkImage> {
  const data = await Skia.Data.fromURI(uri);
  const image = Skia.Image.MakeImageFromEncoded(data);
  if (!image) throw new AppError('photoProcessFailed', 'unknown');
  return image;
}

/**
 * Maskeli görüntüyü üretir. Her bölge önce birkaç hücreye indirilip (pikselleştirme, bilgi geri döndürülemez)
 * sonra büyütülür ve bulanıklaştırılır. Önizleme ve yüklenen dosya aynı fonksiyonla çizilir.
 */
export function composeMasked(image: SkImage, regions: MaskRegion[], scale = 1): SkImage {
  const w = Math.max(1, Math.round(image.width() * scale));
  const h = Math.max(1, Math.round(image.height() * scale));
  const surface = Skia.Surface.Make(w, h);
  if (!surface) throw new AppError('photoProcessFailed', 'unknown');
  const canvas = surface.getCanvas();
  const full = Skia.XYWHRect(0, 0, image.width(), image.height());
  canvas.drawImageRectOptions(image, full, Skia.XYWHRect(0, 0, w, h), FilterMode.Linear, MipmapMode.None, null);

  for (const r of regions) {
    const dst = Skia.XYWHRect(r.box.x * w, r.box.y * h, r.box.width * w, r.box.height * h);
    const src = Skia.XYWHRect(
      r.box.x * image.width(),
      r.box.y * image.height(),
      r.box.width * image.width(),
      r.box.height * image.height(),
    );
    if (dst.width < 1 || dst.height < 1) continue;

    const cells = 7;
    const tw = Math.max(1, Math.round(dst.width >= dst.height ? cells : (cells * dst.width) / dst.height));
    const th = Math.max(1, Math.round(dst.height > dst.width ? cells : (cells * dst.height) / dst.width));
    const tiny = Skia.Surface.Make(tw, th);
    if (!tiny) throw new AppError('photoProcessFailed', 'unknown');
    tiny.getCanvas().drawImageRectOptions(image, src, Skia.XYWHRect(0, 0, tw, th), FilterMode.Linear, MipmapMode.None, null);
    tiny.flush();
    const mosaic = tiny.makeImageSnapshot();

    const sigma = Math.max(6, Math.min(dst.width, dst.height) * 0.12);
    const paint = Skia.Paint();
    paint.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Clamp, null));
    const radius = Math.min(dst.width, dst.height) * (r.kind === 'face' ? 0.45 : 0.18);

    canvas.save();
    canvas.clipRRect(Skia.RRectXY(dst, radius, radius), ClipOp.Intersect, true);
    canvas.drawImageRectOptions(mosaic, Skia.XYWHRect(0, 0, tw, th), dst, FilterMode.Nearest, MipmapMode.None, paint);
    canvas.restore();
  }

  surface.flush();
  // Ham pikselli kopya: kodlama ve ekranda gösterim GPU bağlamından bağımsız çalışsın.
  const snapshot = surface.makeImageSnapshot();
  return snapshot.makeNonTextureImage() ?? snapshot;
}

/** 450 KB sınırına sığana kadar kaliteyi, gerekirse boyutu düşürür (F-02). */
export function encodeWithinLimit(image: SkImage, regions: MaskRegion[]): { bytes: Uint8Array; width: number; height: number } {
  for (const scale of [1, 0.85, 0.7]) {
    const composed = composeMasked(image, regions, scale);
    for (let q = PHOTO_RULES.jpegQuality * 100; q >= 45; q -= 10) {
      const bytes = composed.encodeToBytes(ImageFormat.JPEG, q);
      if (bytes.byteLength > 0 && bytes.byteLength <= PHOTO_RULES.maxBytes)
        return { bytes, width: composed.width(), height: composed.height() };
    }
  }
  throw new AppError('photoTooLarge', 'validation');
}

/** Maskeleri işleyip yüklenmeye hazır dosyayı yazar; maskelenmemiş ara dosyayı siler. */
export async function finalizePhoto(draft: PhotoDraft, manual: MaskRegion[]): Promise<FinalPhoto> {
  try {
    const image = await loadSkImage(draft.workingUri);
    const { bytes, width, height } = encodeWithinLimit(image, [...draft.autoRegions, ...manual]);
    if (hasIdentifyingMetadata(bytes)) throw new AppError('photoProcessFailed', 'unknown');
    const out = new File(dir(OUT_DIR), `${uid()}.jpg`);
    out.create({ overwrite: true });
    out.writeSync(bytes);
    deleteFile(draft.workingUri);
    return { uri: out.uri, width, height, bytes: bytes.byteLength };
  } catch (e) {
    if (e instanceof AppError) throw e;
    if (__DEV__) console.warn('[photo] finalize failed', e);
    throw new AppError('photoProcessFailed', 'unknown');
  }
}

export function discardDraft(draft: PhotoDraft | null) {
  if (draft) deleteFile(draft.workingUri);
}
