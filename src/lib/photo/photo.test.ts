/// <reference types="node" />
// Fotoğraf hattının saf kuralları için testler:  npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasIdentifyingMetadata, readJpegMetadata } from './jpeg.ts';
import {
  countByKind,
  expandBox,
  fitWithin,
  looksLikeLongNumber,
  looksLikePlate,
  manualRegion,
  regionsFromDetection,
} from './regions.ts';

describe('looksLikePlate', () => {
  it('accepts Turkish plates in common OCR spellings', () => {
    for (const s of ['34 ABC 123', '06 A 1234', '35-BK-482', '34ABC12', 'TR 34 KL 4401', '0l AB 123', '81 Z 99'])
      assert.equal(looksLikePlate(s), true, s);
  });

  it('finds a plate inside a longer line', () => {
    assert.equal(looksLikePlate('Taksi 34 TK 1907 Sarıyer'), true);
  });

  it('rejects ordinary words, dates and invalid province codes', () => {
    for (const s of ['MAHALLE', 'Emirgan Parkı', '2026', '12.03.2026', '99 ABC 123', '00 A 12', 'STOP', 'İstinye'])
      assert.equal(looksLikePlate(s), false, s);
  });
});

describe('looksLikeLongNumber', () => {
  it('matches phone and ID numbers with separators', () => {
    for (const s of ['0532 123 45 67', '+90 (212) 555 12 34', 'Tel: 05321234567', '12345678901'])
      assert.equal(looksLikeLongNumber(s), true, s);
  });

  it('ignores short numbers', () => {
    for (const s of ['No: 12', '1453', '34 ABC 123', '2026-12-02']) assert.equal(looksLikeLongNumber(s), false, s);
  });
});

describe('regionsFromDetection', () => {
  it('masks faces generously and only sensitive text', () => {
    const regions = regionsFromDetection({
      faces: [{ x: 0.4, y: 0.4, width: 0.1, height: 0.1 }],
      texts: [
        { text: 'BAKKAL', box: { x: 0.1, y: 0.1, width: 0.2, height: 0.05 } },
        { text: '34 ABC 123', box: { x: 0.5, y: 0.8, width: 0.2, height: 0.05 } },
        { text: 'Ara: 0532 123 45 67', box: { x: 0.1, y: 0.6, width: 0.3, height: 0.04 } },
        { text: 'S4 ABC I23', candidates: ['S4 ABC I23', '34 ABC 123'], box: { x: 0, y: 0, width: 0.1, height: 0.1 } },
      ],
    });
    assert.deepEqual(countByKind(regions), { face: 1, plate: 2, number: 1, manual: 0 });
    const face = regions.find((r) => r.kind === 'face')!.box;
    assert.ok(face.width > 0.1 && face.height > 0.1, 'face box is enlarged');
    assert.ok(face.y < 0.4, 'face box covers the forehead');
  });

  it('drops degenerate boxes', () => {
    assert.equal(regionsFromDetection({ faces: [{ x: 0.5, y: 0.5, width: 0, height: 0 }], texts: [] }).length, 0);
  });
});

describe('geometry', () => {
  it('expandBox stays inside the image', () => {
    const b = expandBox({ x: 0.95, y: 0, width: 0.1, height: 0.1 }, 0.5, 0.5);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 1 && b.y + b.height <= 1);
  });

  it('manualRegion grows a tap into a usable square', () => {
    const r = manualRegion(0.99, 0.5, 0.99, 0.5);
    assert.ok(Math.abs(r.box.width - 0.08) < 1e-9 && r.box.x + r.box.width <= 1);
    assert.equal(r.kind, 'manual');
  });

  it('fitWithin keeps aspect ratio and never upscales (F-01)', () => {
    assert.deepEqual(fitWithin(4032, 3024, 1080), { width: 1080, height: 810, scale: 1080 / 4032 });
    assert.deepEqual(fitWithin(3024, 4032, 1080), { width: 810, height: 1080, scale: 1080 / 4032 });
    assert.deepEqual(fitWithin(800, 600, 1080), { width: 800, height: 600, scale: 1 });
  });
});

describe('readJpegMetadata', () => {
  const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload];
  const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const jpeg = (...segments: number[][]) => new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 2, 0xff, 0xd9]);

  it('detects EXIF, XMP and IPTC blocks', () => {
    const bytes = jpeg(
      seg(0xe0, text('JFIF\0')),
      seg(0xe1, [...text('Exif\0\0'), 1, 2, 3]),
      seg(0xe1, text('http://ns.adobe.com/xap/1.0/\0<x/>')),
      seg(0xed, text('Photoshop 3.0\0')),
    );
    assert.deepEqual(readJpegMetadata(bytes), { isJpeg: true, exif: true, xmp: true, iptc: true });
    assert.equal(hasIdentifyingMetadata(bytes), true);
  });

  it('passes a clean JFIF file', () => {
    const bytes = jpeg(seg(0xe0, text('JFIF\0')), seg(0xdb, new Array(64).fill(1)));
    assert.deepEqual(readJpegMetadata(bytes), { isJpeg: true, exif: false, xmp: false, iptc: false });
    assert.equal(hasIdentifyingMetadata(bytes), false);
  });

  it('reports non-JPEG input', () => {
    assert.equal(readJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47])).isJpeg, false);
  });
});
