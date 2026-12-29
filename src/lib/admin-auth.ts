import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const ADMIN_COOKIE_NAME = 'arj_admin_session';
const SESSION_TTL_HOURS = 4;
const MAX_FAILED_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MINUTES = 15;

export function hashAdminPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 })
    .toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyAdminPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const sep = storedHash.startsWith('scrypt:')
    ? ':'
    : storedHash.startsWith('scrypt$')
      ? '$'
      : null;
  if (!sep) return false;
  const parts = storedHash.split(sep);
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64, {
      N: 16384,
      r: 8,
      p: 1,
    });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getClientIp(request: NextRequest): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim().slice(0, 64);
  return '127.0.0.1';
}

let ephemeralAdminDevSecret: string | null = null;

function getAdminSessionSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (secret && secret.length >= 16 && !secret.startsWith('CHANGE_ME')) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'ADMIN_SESSION_SECRET environment variable must be configured in production.'
    );
  }
  if (!ephemeralAdminDevSecret) {
    ephemeralAdminDevSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      '[admin-auth] ADMIN_SESSION_SECRET is not set; using ephemeral development secret.'
    );
  }
  return ephemeralAdminDevSecret;
}

export function hashUserAgent(ua: string | null): string {
  const secret = getAdminSessionSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`ua:${ua || 'unknown'}`)
    .digest('hex');
}

function hashSessionToken(rawToken: string): string {
  const secret = getAdminSessionSecret();
  return crypto.createHmac('sha256', secret).update(`sess:${rawToken}`).digest('hex');
}

export async function checkAdminRateLimit(
  ip: string
): Promise<{ allowed: boolean; remaining: number }> {
  const res = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM admin_login_attempts
     WHERE ip_address = $1
       AND succeeded = false
       AND created_at > now() - ($2 || ' minutes')::interval`,
    [ip, String(RATE_LIMIT_WINDOW_MINUTES)]
  );
  const failed = Number(res.rows[0]?.count || 0);
  return {
    allowed: failed < MAX_FAILED_ATTEMPTS,
    remaining: Math.max(0, MAX_FAILED_ATTEMPTS - failed),
  };
}

export async function recordAdminLoginAttempt(
  ip: string,
  username: string,
  succeeded: boolean
): Promise<void> {
  await query(
    `INSERT INTO admin_login_attempts (ip_address, username, succeeded)
     VALUES ($1, $2, $3)`,
    [ip, username.slice(0, 64), succeeded]
  ).catch(() => {});
}

export async function logAdminAudit(params: {
  actor: string;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  ip?: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await query(
    `INSERT INTO admin_audit_logs (actor, action, target_type, target_id, ip_address, meta_json)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      params.actor,
      params.action,
      params.targetType ?? null,
      params.targetId ?? null,
      params.ip ?? null,
      JSON.stringify(params.meta ?? {}),
    ]
  ).catch((err) => {
    console.warn('[admin-audit] failed to log:', err);
  });
}

export async function createAdminSession(params: {
  username: string;
  ip: string;
  userAgent: string | null;
}): Promise<{ rawToken: string; csrfToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const uaHash = hashUserAgent(params.userAgent);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000);

  await query(
    `INSERT INTO admin_sessions (token_hash, username, ip_address, user_agent_hash, csrf_token, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [tokenHash, params.username, params.ip, uaHash, csrfToken, expiresAt.toISOString()]
  );

  return { rawToken, csrfToken, expiresAt };
}

export function attachAdminCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: Date
): void {
  response.cookies.set(ADMIN_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export function clearAdminCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export interface AdminSessionInfo {
  id: string;
  username: string;
  csrfToken: string;
  ip: string;
}

export type RequireAdminResult =
  | { ok: true; session: AdminSessionInfo }
  | { ok: false; response: NextResponse };

export async function requireAdminAuth(
  request: NextRequest,
  options: { requireCsrf?: boolean } = {}
): Promise<RequireAdminResult> {
  const rawToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!rawToken) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'ADMIN_UNAUTHORIZED', error: 'ورود سوپرادمین الزامی است.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  const tokenHash = hashSessionToken(rawToken);
  const uaHash = hashUserAgent(request.headers.get('user-agent'));

  try {
    const res = await query<{
      id: string;
      username: string;
      user_agent_hash: string;
      csrf_token: string;
    }>(
      `SELECT id, username, user_agent_hash, csrf_token
       FROM admin_sessions
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
       LIMIT 1`,
      [tokenHash]
    );

    if (res.rowCount === 0) {
      return {
        ok: false,
        response: NextResponse.json(
          { code: 'ADMIN_SESSION_EXPIRED', error: 'نشست ادمین منقضی شده است.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        ),
      };
    }

    const row = res.rows[0];
    if (!timingSafeEqualString(row.user_agent_hash, uaHash)) {
      return {
        ok: false,
        response: NextResponse.json(
          { code: 'ADMIN_UA_MISMATCH', error: 'عدم تطابق نشست امنیتی.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        ),
      };
    }

    if (options.requireCsrf) {
      const origin = request.headers.get('origin');
      const host = request.headers.get('host');
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host) {
            return {
              ok: false,
              response: NextResponse.json(
                { code: 'CSRF_ORIGIN_MISMATCH', error: 'درخواست نامعتبر (Origin).' },
                { status: 403 }
              ),
            };
          }
        } catch {
          return {
            ok: false,
            response: NextResponse.json(
              { code: 'CSRF_ORIGIN_INVALID', error: 'درخواست نامعتبر.' },
              { status: 403 }
            ),
          };
        }
      }

      const providedCsrf = request.headers.get('x-arj-csrf') || '';
      if (!timingSafeEqualString(providedCsrf, row.csrf_token)) {
        return {
          ok: false,
          response: NextResponse.json(
            { code: 'CSRF_TOKEN_INVALID', error: 'توکن امنیتی CSRF نامعتبر است.' },
            { status: 403 }
          ),
        };
      }
    }

    return {
      ok: true,
      session: {
        id: row.id,
        username: row.username,
        csrfToken: row.csrf_token,
        ip: getClientIp(request),
      },
    };
  } catch (err) {
    console.error('[admin-auth] DB error:', err);
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'DB_ERROR', error: 'خطا در بررسی نشست امنیتی.' },
        { status: 503 }
      ),
    };
  }
}

export async function revokeAdminSessionByToken(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await query(
    `UPDATE admin_sessions SET revoked_at = now() WHERE token_hash = $1`,
    [tokenHash]
  ).catch(() => {});
}
