import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export interface SessionJwtPayload {
  sub: string;
  eitaaUserId: number;
  deviceId: string;
  isDemo?: boolean;
}

export interface AuthenticatedUser {
  id: string;
  eitaa_user_id: number;
  first_name: string | null;
  last_name: string | null;
  allows_write_to_pm: boolean;
  notifications_enabled: boolean;
  welcomed_at: string | null;
  last_device_id: string | null;
  consent_accepted_at: string | null;
}

let ephemeralDevSecret: string | null = null;

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 16 && !secret.startsWith('CHANGE_ME')) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be configured in production.');
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[auth] JWT_SECRET is not set; using ephemeral development secret.');
  }
  return ephemeralDevSecret;
}

export function signSessionToken(payload: SessionJwtPayload): string {
  const expiresIn = (process.env.JWT_EXPIRES_IN || '30d') as SignOptions['expiresIn'];
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn,
  });
}

export function verifySessionToken(token: string): SessionJwtPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;

    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.eitaaUserId !== 'number' ||
      typeof decoded.deviceId !== 'string'
    ) {
      return null;
    }

    return {
      sub: decoded.sub,
      eitaaUserId: decoded.eitaaUserId,
      deviceId: decoded.deviceId,
      isDemo: Boolean(decoded.isDemo),
    };
  } catch {
    return null;
  }
}

export type RequireAuthResult =
  | { ok: true; user: AuthenticatedUser; deviceId: string; isDemo: boolean }
  | { ok: false; response: NextResponse };

export async function requireAuth(request: NextRequest): Promise<RequireAuthResult> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'UNAUTHORIZED', error: 'احراز هویت انجام نشده است.' },
        { status: 401 }
      ),
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'TOKEN_INVALID', error: 'توکن نشست نامعتبر یا منقضی است.' },
        { status: 401 }
      ),
    };
  }

  try {
    const res = await query<AuthenticatedUser>(
      `SELECT id, eitaa_user_id::bigint AS eitaa_user_id, first_name, last_name,
              allows_write_to_pm, notifications_enabled, welcomed_at, last_device_id,
              consent_accepted_at
       FROM users
       WHERE id = $1`,
      [payload.sub]
    );

    if (res.rowCount === 0) {
      return {
        ok: false,
        response: NextResponse.json(
          { code: 'USER_NOT_FOUND', error: 'کاربر یافت نشد.' },
          { status: 401 }
        ),
      };
    }

    const row = res.rows[0];
    if (row.last_device_id && payload.deviceId !== row.last_device_id) {
      return {
        ok: false,
        response: NextResponse.json(
          { code: 'DEVICE_MISMATCH', error: 'نشست متعلق به این دستگاه نیست. لطفاً برنامک را دوباره باز کنید.' },
          { status: 401 }
        ),
      };
    }

    return {
      ok: true,
      user: {
        ...row,
        eitaa_user_id: Number(row.eitaa_user_id),
      },
      deviceId: payload.deviceId,
      isDemo: Boolean(payload.isDemo),
    };
  } catch (err) {
    console.error('[auth] requireAuth DB error:', err);
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'DB_ERROR', error: 'خطا در اتصال به پایگاه داده.' },
        { status: 503 }
      ),
    };
  }
}
