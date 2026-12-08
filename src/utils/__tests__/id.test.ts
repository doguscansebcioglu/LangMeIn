import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateId } from '../id';

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('generateId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns a valid UUID v4 when crypto.randomUUID is available', () => {
    const id = generateId();
    expect(id).toMatch(UUID_V4_RE);
  });

  it('falls back to crypto.getRandomValues when crypto.randomUUID is undefined (non-HTTPS contexts)', () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', {
      getRandomValues: originalCrypto.getRandomValues.bind(originalCrypto),
    });

    const a = generateId();
    const b = generateId();
    expect(a).toMatch(UUID_V4_RE);
    expect(b).toMatch(UUID_V4_RE);
    expect(a).not.toBe(b);
  });

  it('still generates distinct non-empty IDs when crypto is completely unavailable', () => {
    vi.stubGlobal('crypto', undefined);
    const a = generateId();
    const b = generateId();
    expect(a.length).toBeGreaterThan(8);
    expect(a).not.toBe(b);
  });
});
