import { requireOptionalNativeModule } from 'expo';

/** Normalised rectangle (0…1), origin at the top-left of the upright image. */
export type Box = { x: number; y: number; width: number; height: number };

export type TextLine = {
  text: string;
  /** Alternative readings of the same line (iOS returns up to 3). Plates are often misread by one character. */
  candidates: string[];
  box: Box;
};

export type Detection = {
  width: number;
  height: number;
  faces: Box[];
  texts: TextLine[];
};

type NativeModule = { detect(uri: string): Promise<Detection> };

// Optional: a build made before this module was added has no native side. The caller must then
// refuse to upload instead of sending an unmasked photo (HW-PM-003 F-03, F-05).
const native = requireOptionalNativeModule<NativeModule>('PrivacyDetector');

export const isDetectorAvailable = native != null;

/** Detects faces and text lines on the device (iOS: Apple Vision, Android: Google ML Kit). */
export async function detect(uri: string): Promise<Detection> {
  if (!native) throw new Error('PrivacyDetector native module is not in this build');
  return native.detect(uri);
}
