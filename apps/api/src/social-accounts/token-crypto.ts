
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function getKey(): Buffer {
  const value = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;

  if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error(
      'SOCIAL_TOKEN_ENCRYPTION_KEY must be 64 hex characters',
    );
  }

  return Buffer.from(value, 'hex');
}

export function encryptToken(value: string): string {
  const iv = randomBytes(12);

  const cipher = createCipheriv(
    ALGORITHM,
    getKey(),
    iv,
  );

  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    'v1',
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

export function decryptToken(value: string): string {
  const parts = value.split('.');

  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted token format');
  }

  const [, iv, tag, encrypted] = parts;

  const decipher = createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(iv, 'base64url'),
  );

  decipher.setAuthTag(
    Buffer.from(tag, 'base64url'),
  );

  const plaintext = Buffer.concat([
    decipher.update(
      Buffer.from(encrypted, 'base64url'),
    ),
    decipher.final(),
  ]);

  return plaintext.toString('utf8');
}
