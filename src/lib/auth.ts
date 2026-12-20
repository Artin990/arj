import jwt, { SignOptions } from 'jsonwebtoken';
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export interface SessionJwtPayload {
  sub: string;
  eitaaUserId: number;
  deviceId: string;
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
}

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'arj-dev-fallback-secret-change-in-production';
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
    };
  } catch {
    return null;
  }
}

export type RequireAuthResult =
  | { ok: true; user: AuthenticatedUser; deviceId: string }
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
              allows_write_to_pm, notifications_enabled, welcomed_at, last_device_id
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
    return {
      ok: true,
      user: {
        ...row,
        eitaa_user_id: Number(row.eitaa_user_id),
      },
      deviceId: payload.deviceId,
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
