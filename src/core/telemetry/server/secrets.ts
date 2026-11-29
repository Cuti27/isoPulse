import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ENV_REF_PATTERN = /^\$\{([A-Z0-9_]+)\}$/;
const MIN_KEY_LENGTH = 16;
const ENCRYPTED_PREFIX = 'enc:v1:';
const ENV_PREFIX = 'env:';

/**
 * Environment variables that telemetry sources must never reference. They hold
 * process control data or this deployment's own secrets, so exposing them to a
 * connector would let a probe read the server's environment (SEC-04).
 */
const PROTECTED_ENV_PREFIXES = [
  'ISOPULSE_',
  'AWS_',
  'GITHUB_',
  'DATABASE_',
  'NODE_',
  'NPM_',
  'PNPM_',
] as const;

const PROTECTED_ENV_NAMES: ReadonlySet<string> = new Set([
  'PATH',
  'HOME',
  'USER',
  'SHELL',
  'PWD',
  'SECRET_KEY',
  'SESSION_SECRET',
]);

const PROTECTED_ENV_ERROR =
  'Protected environment variable cannot be referenced by telemetry sources';

/** True when `name` points at a process-control or instance-secret variable. */
export function isProtectedEnvVar(name: string): boolean {
  const normalized = name.trim().toUpperCase();
  if (normalized.length === 0) return false;
  if (PROTECTED_ENV_NAMES.has(normalized)) return true;
  return PROTECTED_ENV_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export type SecretMode = 'none' | 'env' | 'encrypted';

export interface StoredSecretInspection {
  hasSecret: boolean;
  secretMode: SecretMode;
  /** `"${NAME}"` when the stored secret is an environment reference, otherwise null. */
  secretEnvRef: string | null;
}

/**
 * The vault key is optional. Env references work without it; raw tokens are
 * only accepted when an operator has configured a stable server-side key.
 */
export function isEncryptionKeyConfigured(): boolean {
  const key = process.env.ISOPULSE_SECRET_KEY;
  return typeof key === 'string' && key.length >= MIN_KEY_LENGTH;
}

function deriveKey(): Buffer {
  const raw = process.env.ISOPULSE_SECRET_KEY;
  if (typeof raw !== 'string' || raw.length < MIN_KEY_LENGTH) {
    throw new Error(
      'Set ISOPULSE_SECRET_KEY in server .env to store encrypted tokens, or use an environment variable reference like ${PORTAINER_API_KEY}',
    );
  }
  return createHash('sha256').update(raw, 'utf8').digest();
}

function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${ciphertext.toString('hex')}`;
}

function decryptSecret(stored: string): string | null {
  const parts = stored.split(':');
  if (parts.length !== 5) return null;
  const [scheme, version, ivHex, tagHex, cipherHex] = parts;
  if (scheme !== 'enc' || version !== 'v1') return null;
  if (!ivHex || !tagHex || !cipherHex) return null;

  try {
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return plaintext.toString('utf8');
  } catch {
    // Wrong key, truncated payload or tampered ciphertext: fail closed.
    return null;
  }
}

/**
 * Converts a user supplied secret into the only two formats ever written to
 * SQLite: `env:NAME` for `${NAME}` references and `enc:v1:...` for raw tokens.
 * Plaintext never reaches the database.
 */
export function sealSecret(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  const envMatch = ENV_REF_PATTERN.exec(trimmed);
  if (envMatch) {
    const name = envMatch[1];
    if (!name) return null;
    if (isProtectedEnvVar(name)) throw new Error(PROTECTED_ENV_ERROR);
    return `${ENV_PREFIX}${name}`;
  }

  if (!isEncryptionKeyConfigured()) {
    throw new Error(
      'Set ISOPULSE_SECRET_KEY in server .env to store encrypted tokens, or use an environment variable reference like ${PORTAINER_API_KEY}',
    );
  }
  return encryptSecret(trimmed);
}

/**
 * Resolves a stored secret for one connector call. The plaintext only exists
 * in server process memory for the duration of that request.
 */
export function resolveStoredSecret(stored: string | null): string | null {
  if (typeof stored !== 'string' || stored.length === 0) return null;

  if (stored.startsWith(ENV_PREFIX)) {
    const name = stored.slice(ENV_PREFIX.length);
    if (name.length === 0) return null;
    if (isProtectedEnvVar(name)) throw new Error(PROTECTED_ENV_ERROR);
    const value = process.env[name];
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  if (stored.startsWith(ENCRYPTED_PREFIX)) {
    return decryptSecret(stored);
  }

  return null;
}

/**
 * Safe metadata for the admin UI: never returns the secret itself, only how it
 * is stored and (for env references) the public variable expression.
 */
export function inspectStoredSecret(stored: string | null): StoredSecretInspection {
  if (typeof stored !== 'string' || stored.length === 0) {
    return { hasSecret: false, secretMode: 'none', secretEnvRef: null };
  }

  if (stored.startsWith(ENV_PREFIX)) {
    const name = stored.slice(ENV_PREFIX.length);
    if (name.length === 0) {
      return { hasSecret: false, secretMode: 'none', secretEnvRef: null };
    }
    return { hasSecret: true, secretMode: 'env', secretEnvRef: `\${${name}}` };
  }

  if (stored.startsWith(ENCRYPTED_PREFIX)) {
    return { hasSecret: true, secretMode: 'encrypted', secretEnvRef: null };
  }

  return { hasSecret: false, secretMode: 'none', secretEnvRef: null };
}
