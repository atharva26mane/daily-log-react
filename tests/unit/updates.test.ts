import { describe, expect, it } from 'vitest';
import { isNewer, parseManifest } from '../../src/lib/native/updates';

const URL = 'https://github.com/atharva26mane/daily-log-react/releases/download/next-latest/web-bundle.zip';

describe('in-app update manifest', () => {
  it('reads a good update.json (text or already parsed)', () => {
    const m = { version: '6b1b222', url: URL };
    expect(parseManifest(JSON.stringify(m))).toEqual(m);
    expect(parseManifest(m)).toEqual(m);
  });

  it('refuses anything odd', () => {
    expect(parseManifest('not json')).toBeNull();
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ version: 'zz', url: URL })).toBeNull();
    expect(parseManifest({ version: '6b1b222', url: 'https://evil.example/x.zip' })).toBeNull();
    expect(parseManifest({ version: '6b1b222' })).toBeNull();
  });

  it('only a different, real build counts as newer; a local dev run never updates', () => {
    const m = { version: '6b1b222', url: URL };
    expect(isNewer(m, '4e64672')).toBe(true);
    expect(isNewer(m, '6B1B222')).toBe(false);
    expect(isNewer(m, 'dev')).toBe(false);
  });
});
