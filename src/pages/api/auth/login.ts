import type { APIRoute } from 'astro';
import {
  authenticateUser,
  buildSessionCookie,
  checkLoginRateLimit,
  resetLoginRateLimit,
} from '../../../core/auth';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

function readCredentials(raw: unknown): { username: string; password: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  if (!('username' in raw) || !('password' in raw)) return null;
  const { username, password } = raw;
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  return { username, password };
}

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || clientAddress || 'unknown';

  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({ error: 'Too many login attempts', retryAfterSec: limit.retryAfterSec }),
      {
        status: 429,
        headers: {
          ...JSON_HEADERS,
          'Retry-After': String(limit.retryAfterSec),
        },
      },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    raw = null;
  }

  const credentials = readCredentials(raw);
  if (!credentials) {
    return new Response(JSON.stringify({ error: 'Invalid username or password' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const result = await authenticateUser(credentials.username, credentials.password);
  if (!result) {
    return new Response(JSON.stringify({ error: 'Invalid username or password' }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  resetLoginRateLimit(ip);

  const secure = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return new Response(JSON.stringify({ user: result.user }), {
    status: 200,
    headers: {
      ...JSON_HEADERS,
      'Set-Cookie': buildSessionCookie(result.rawToken, secure, 60 * 60 * 24 * 7),
    },
  });
};
