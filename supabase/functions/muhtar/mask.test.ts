/// <reference types="node" />
// Muhtar maskeleme kuralları:  npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPersonalRecordQuestion, maskPersonalData } from './mask.ts';

describe('maskPersonalData', () => {
  it('masks Turkish ID, phone numbers, email and IBAN', () => {
    const r = maskPersonalData(
      'TC 12345678901, tel 0532 123 45 67, +90 (212) 555 12 34, mail ali.veli@example.com, IBAN TR12 0006 1005 1978 6457 8413 26',
    );
    assert.equal(r.text.includes('12345678901'), false);
    assert.equal(r.text.includes('0532'), false);
    assert.equal(r.text.includes('555 12 34'), false);
    assert.equal(r.text.includes('example.com'), false);
    assert.equal(r.text.includes('TR12'), false);
    assert.equal(r.masked, 5);
    assert.equal(r.unsafe, false);
  });

  it('masks door and flat numbers but keeps the street name', () => {
    const r = maskPersonalData('Çınar Sokak No: 12/3 Daire 4 için ikametgâh lazım');
    assert.match(r.text, /Çınar Sokak/);
    assert.equal(/\d/.test(r.text), false);
  });

  it('leaves ordinary questions untouched', () => {
    const q = 'İkametgâh belgesini nereden alırım? 2 gün içinde lazım.';
    const r = maskPersonalData(q);
    assert.equal(r.text, q);
    assert.equal(r.masked, 0);
    assert.equal(r.unsafe, false);
  });

  it('flags unknown long numbers as unsafe', () => {
    assert.equal(maskPersonalData('Abone numaram 98 76 54 32 1').unsafe, true);
  });
});

describe('isPersonalRecordQuestion', () => {
  it('rejects personal record lookups', () => {
    assert.equal(isPersonalRecordQuestion('Trafik cezam var mı?'), true);
    assert.equal(isPersonalRecordQuestion('Vergi borcum ne kadar'), true);
  });

  it('allows general questions about rules', () => {
    assert.equal(isPersonalRecordQuestion('Adres değişikliğini bildirmezsem ceza var mı?'), false);
    assert.equal(isPersonalRecordQuestion('Muhtarlık kaçta açılıyor?'), false);
  });
});
