import crypto from 'node:crypto';

export type AdminRole = 'owner' | 'admin';

export interface SessionPayload {
  sub: string;
  username: string;
  role: AdminRole;
  tv: number;
  jti: string;
  iat: number;
  exp: number;
}

const SCRYPT_KEYLEN = 64;
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,30}[a-z0-9]$/;

export function normalizeUsername(raw: string): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function validateUsername(raw: string): string | null {
  if (typeof raw !== 'string') {
    return 'Логин должен быть строкой.';
  }
  const normalized = normalizeUsername(raw);
  if (normalized.length < 3 || normalized.length > 32) {
    return 'Логин должен содержать от 3 до 32 символов.';
  }
  if (!USERNAME_PATTERN.test(normalized)) {
    return 'Логин может содержать только латинские буквы, цифры, точку, дефис или подчёркивание.';
  }
  return null;
}

export function validateDisplayName(raw: string): string | null {
  if (typeof raw !== 'string') {
    return 'Имя должно быть строкой.';
  }
  if (raw.trim().length > 60) {
    return 'Имя не может быть длиннее 60 символов.';
  }
  return null;
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string') {
    return 'Пароль должен быть строкой.';
  }
  const trimmed = password.trim();
  if (trimmed.length < 6) {
    return 'Пароль должен содержать не менее 6 символов.';
  }
  if (password.length > 128) {
    return 'Пароль не может быть длиннее 128 символов.';
  }
  return null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || expectedHex.length !== SCRYPT_KEYLEN * 2) {
    return false;
  }
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function verifyEnvPassword(input: string, envPassword: string): boolean {
  if (typeof input !== 'string' || typeof envPassword !== 'string' || envPassword.length === 0) {
    return false;
  }
  const inputDigest = crypto.createHash('sha256').update(input, 'utf8').digest();
  const envDigest = crypto.createHash('sha256').update(envPassword, 'utf8').digest();
  return crypto.timingSafeEqual(inputDigest, envDigest);
}

export function signSessionToken(
  secret: Buffer,
  subject: {
    userId: string;
    username: string;
    role: AdminRole;
    tokenVersion: number;
  },
  nowMs = Date.now(),
): { token: string; expiresAt: number } {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + SESSION_TTL_SECONDS;
  const payload: SessionPayload = {
    sub: subject.userId,
    username: subject.username,
    role: subject.role,
    tv: subject.tokenVersion,
    jti: crypto.randomBytes(16).toString('hex'),
    iat,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return {
    token: `${payloadB64}.${signature}`,
    expiresAt: exp * 1000,
  };
}

export function verifySessionToken(
  token: string,
  secret: Buffer,
  revokedJtis: Readonly<{ has(key: string): boolean }>,
  nowMs = Date.now(),
): SessionPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !decoded ||
      typeof decoded.sub !== 'string' ||
      decoded.sub.length === 0 ||
      typeof decoded.username !== 'string' ||
      decoded.username.length === 0 ||
      (decoded.role !== 'owner' && decoded.role !== 'admin') ||
      typeof decoded.tv !== 'number' ||
      typeof decoded.jti !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (revokedJtis.has(decoded.jti)) {
      return null;
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (decoded.exp <= nowSec) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
