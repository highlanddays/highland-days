import { describe, expect, it } from 'vitest';
import { byteRange, isAsset } from './range';

describe('byteRange', () => {
  it.each([
    [null, { kind: 'full' }],
    ['', { kind: 'full' }],
    ['bytes=-', { kind: 'full' }],
    ['items=0-5', { kind: 'full' }],
    ['bytes=0-', { kind: 'part', start: 0, end: 99 }],
    ['bytes=10-19', { kind: 'part', start: 10, end: 19 }],
    ['bytes=90-500', { kind: 'part', start: 90, end: 99 }],
    ['bytes=-30', { kind: 'part', start: 70, end: 99 }],
    ['bytes=-500', { kind: 'part', start: 0, end: 99 }],
    ['bytes=100-', { kind: 'none' }],
    ['bytes=20-10', { kind: 'none' }],
  ])('%s', (header, expected) => {
    expect(byteRange(header, 100)).toEqual(expected);
  });
});

describe('isAsset', () => {
  const origin = 'https://game.test';
  it('hanya aset di bawah scope pada origin yang sama', () => {
    expect(isAsset(new URL('https://game.test/assets/a.glb?v=1'), origin, '/')).toBe(true);
    expect(isAsset(new URL('https://game.test/_app/main.js'), origin, '/')).toBe(false);
    expect(isAsset(new URL('https://cdn.test/assets/a.glb'), origin, '/')).toBe(false);
    expect(isAsset(new URL('https://game.test/sub/assets/a.glb'), origin, '/sub/')).toBe(true);
    expect(isAsset(new URL('https://game.test/assets/a.glb'), origin, '/sub/')).toBe(false);
  });
});
