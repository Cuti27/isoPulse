import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  inspectStoredSecret,
  isEncryptionKeyConfigured,
  resolveStoredSecret,
  sealSecret,
} from '../../src/core/telemetry/server/secrets';

const MANAGED_ENV_KEYS = [
  'ISOPULSE_SECRET_KEY',
  'PORTAINER_TEST_REF_TOKEN',
  'PORTAINER_UNSET_REF_TOKEN',
] as const;

type ManagedEnvKey = (typeof MANAGED_ENV_KEYS)[number];

let envSnapshot: Partial<Record<ManagedEnvKey, string>> = {};

beforeEach(() => {
  envSnapshot = {};
  for (const key of MANAGED_ENV_KEYS) {
    const value = process.env[key];
    if (value !== undefined) envSnapshot[key] = value;
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of MANAGED_ENV_KEYS) {
    delete process.env[key];
    const value = envSnapshot[key];
    if (value !== undefined) process.env[key] = value;
  }
  envSnapshot = {};
});

describe('isEncryptionKeyConfigured', () => {
  it('is false when ISOPULSE_SECRET_KEY is unset', () => {
    expect(isEncryptionKeyConfigured()).toBe(false);
  });

  it('is false when the key is shorter than 16 characters', () => {
    process.env.ISOPULSE_SECRET_KEY = 'short-key';
    expect(isEncryptionKeyConfigured()).toBe(false);
  });

  it('is true when the key has at least 16 characters', () => {
    process.env.ISOPULSE_SECRET_KEY = '0123456789abcdef';
    expect(isEncryptionKeyConfigured()).toBe(true);
  });
});

describe('environment variable references', () => {
  it('seals ${ENV_VAR} references without ISOPULSE_SECRET_KEY', () => {
    const stored = sealSecret('${PORTAINER_TEST_REF_TOKEN}');
    expect(stored).toBe('env:PORTAINER_TEST_REF_TOKEN');
    expect(isEncryptionKeyConfigured()).toBe(false);
  });

  it('resolves the referenced value from process.env', () => {
    const stored = sealSecret('${PORTAINER_TEST_REF_TOKEN}');
    process.env.PORTAINER_TEST_REF_TOKEN = 'reference-value';
    expect(resolveStoredSecret(stored)).toBe('reference-value');
  });

  it('returns null when the referenced variable is missing', () => {
    const stored = sealSecret('${PORTAINER_UNSET_REF_TOKEN}');
    expect(resolveStoredSecret(stored)).toBeNull();
  });

  it('inspects an env reference without leaking the secret', () => {
    const inspection = inspectStoredSecret(sealSecret('${PORTAINER_TEST_REF_TOKEN}'));
    expect(inspection).toEqual({
      hasSecret: true,
      secretMode: 'env',
      secretEnvRef: '${PORTAINER_TEST_REF_TOKEN}',
    });
    expect(JSON.stringify(inspection)).not.toContain('reference-value');
  });

  it('does not treat arbitrary raw text as an env reference', () => {
    expect(() => sealSecret('${lower-case-ref}')).toThrow(/ISOPULSE_SECRET_KEY/);
  });
});

describe('raw secrets require ISOPULSE_SECRET_KEY', () => {
  it('throws a clear error when no key is configured', () => {
    expect(() => sealSecret('super-secret-token')).toThrow(/ISOPULSE_SECRET_KEY/);
  });

  it('does not write anything for an empty secret', () => {
    expect(sealSecret('')).toBeNull();
    expect(sealSecret('   ')).toBeNull();
    expect(sealSecret('')).not.toBe('super-secret-token');
  });
});

describe('AES-256-GCM encrypted secrets', () => {
  beforeEach(() => {
    process.env.ISOPULSE_SECRET_KEY = 'unit-test-key-0123456789abcdef';
  });

  it('roundtrips a raw secret without storing plaintext', () => {
    const plaintext = 'portainer-api-token-value';
    const stored = sealSecret(plaintext);
    expect(stored).not.toBeNull();
    expect(stored).not.toBe(plaintext);
    expect(stored).not.toContain(plaintext);
    expect(stored?.startsWith('enc:v1:')).toBe(true);

    expect(resolveStoredSecret(stored)).toBe(plaintext);
  });

  it('produces a different ciphertext for the same plaintext (random IV)', () => {
    const first = sealSecret('repeatable-token');
    const second = sealSecret('repeatable-token');
    expect(first).not.toBe(second);
    expect(resolveStoredSecret(first)).toBe('repeatable-token');
    expect(resolveStoredSecret(second)).toBe('repeatable-token');
  });

  it('inspects an encrypted secret as encrypted', () => {
    const inspection = inspectStoredSecret(sealSecret('portainer-api-token-value'));
    expect(inspection).toEqual({
      hasSecret: true,
      secretMode: 'encrypted',
      secretEnvRef: null,
    });
  });

  it('fails closed for a tampered ciphertext', () => {
    const stored = sealSecret('portainer-api-token-value');
    expect(stored).not.toBeNull();
    const segments = (stored ?? '').split(':');
    expect(segments).toHaveLength(5);

    const cipherHex = segments[4] ?? '';
    const flipped = cipherHex.startsWith('a') ? `b${cipherHex.slice(1)}` : `a${cipherHex.slice(1)}`;
    const tampered = [...segments.slice(0, 4), flipped].join(':');

    expect(tampered).not.toBe(stored);
    expect(resolveStoredSecret(tampered)).toBeNull();
  });

  it('fails closed when decrypted with a different key', () => {
    const stored = sealSecret('portainer-api-token-value');
    process.env.ISOPULSE_SECRET_KEY = 'a-completely-different-secret-key';
    expect(resolveStoredSecret(stored)).toBeNull();
  });

  it('fails closed when the key is removed after sealing', () => {
    const stored = sealSecret('portainer-api-token-value');
    delete process.env.ISOPULSE_SECRET_KEY;
    expect(resolveStoredSecret(stored)).toBeNull();
  });

  it('fails closed for truncated payloads', () => {
    expect(resolveStoredSecret('enc:v1:deadbeef')).toBeNull();
    expect(resolveStoredSecret('enc:v1:::')).toBeNull();
    expect(resolveStoredSecret('enc:v2:00:00:00')).toBeNull();
  });
});

describe('inspectStoredSecret for absent or unknown values', () => {
  it('reports no secret for null and empty values', () => {
    expect(inspectStoredSecret(null)).toEqual({
      hasSecret: false,
      secretMode: 'none',
      secretEnvRef: null,
    });
    expect(inspectStoredSecret('')).toEqual({
      hasSecret: false,
      secretMode: 'none',
      secretEnvRef: null,
    });
  });

  it('reports no secret for legacy plaintext values', () => {
    expect(inspectStoredSecret('plain-text-token')).toEqual({
      hasSecret: false,
      secretMode: 'none',
      secretEnvRef: null,
    });
    expect(resolveStoredSecret('plain-text-token')).toBeNull();
  });
});
