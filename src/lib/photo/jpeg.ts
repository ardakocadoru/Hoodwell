// JPEG üst verisi denetimi. Yüklenecek dosyada EXIF (konum dahil), XMP ya da IPTC kalmadığını doğrular (TR-04).
// React Native'e bağımlı değildir; `npm test` ile Node üzerinde test edilir.

export type JpegMetadata = { isJpeg: boolean; exif: boolean; xmp: boolean; iptc: boolean };

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, Math.min(bytes.length, start + length)));

/** Görüntü verisine (SOS) kadar olan bölümleri tarar. */
export function readJpegMetadata(bytes: Uint8Array): JpegMetadata {
  const result: JpegMetadata = { isJpeg: false, exif: false, xmp: false, iptc: false };
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return result;
  result.isJpeg = true;

  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) break;
    const marker = bytes[i + 1]!;
    // Dolgu baytları ve uzunluğu olmayan işaretler.
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) break;
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (length < 2) break;
    const payload = i + 4;
    if (marker === 0xe1) {
      if (ascii(bytes, payload, 6) === 'Exif\0\0') result.exif = true;
      if (ascii(bytes, payload, 28).startsWith('http://ns.adobe.com/xap/1.0/')) result.xmp = true;
    }
    if (marker === 0xed) result.iptc = true;
    i += 2 + length;
  }
  return result;
}

export function hasIdentifyingMetadata(bytes: Uint8Array) {
  const m = readJpegMetadata(bytes);
  return m.exif || m.xmp || m.iptc;
}
