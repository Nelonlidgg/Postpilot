
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import {
  decryptToken,
  encryptToken,
} from './token-crypto.js';

describe('Social account token encryption', () => {
  const previousKey =
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY =
      '0123456789abcdef'.repeat(4);
  });

  afterEach(() => {
    if (previousKey === undefined) {
      delete process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.SOCIAL_TOKEN_ENCRYPTION_KEY =
        previousKey;
    }
  });

  it('encrypts and decrypts a token', () => {
    const token = 'example-secret-access-token';

    const encrypted = encryptToken(token);

    expect(encrypted).not.toContain(token);
    expect(decryptToken(encrypted)).toBe(token);
  });

  it('produces different ciphertext each time', () => {
    const token = 'same-token';

    const first = encryptToken(token);
    const second = encryptToken(token);

    expect(first).not.toBe(second);
    expect(decryptToken(first)).toBe(token);
    expect(decryptToken(second)).toBe(token);
  });

  it('rejects a modified authentication tag', () => {
    const encrypted = encryptToken('secret');

    const parts = encrypted.split('.');

    parts[2] = Buffer.alloc(16, 0).toString(
      'base64url',
    );

    expect(() =>
      decryptToken(parts.join('.')),
    ).toThrow();
  });

  it('rejects an invalid encryption key', () => {
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY =
      'invalid-key';

    expect(() =>
      encryptToken('secret'),
    ).toThrow();
  });
});
