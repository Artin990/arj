import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query, logAnalyticsEvent } from '@/lib/db';
import { validateInitData } from '@/lib/validate-initdata';
import { signSessionToken, AuthenticatedUser } from '@/lib/auth';
import { sendEitaaMessage } from '@/lib/eitaa-api';

export const dynamic = 'force-dynamic';

const authBodySchema = z.object({
  initData: z.string().optional().default(''),
  deviceId: z.string().min(1).max(128).optional().default('web-device'),
  demo: z.boolean().optional().default(false),
  startParam: z.string().max(128).nullable().optional(),
});

function deriveIsolatedDemoUserId(deviceId: string): number {
  const digest = crypto.createHash('sha256').update(deviceId).digest();
  const offset = digest.readUInt32BE(0) % 900000;
  return 999000000 + offset;
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'بدنه درخواست نامعتبر است.' },
      { status: 400 }
    );
  }

  const parsed = authBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'پارامترهای ورود نامعتبر است.' },
      { status: 400 }
    );
  }

  const { initData, deviceId, demo, startParam: bodyStartParam } = parsed.data;

  let eitaaUserId: number;
  let firstName: string | null = null;
  let lastName: string | null = null;
  let allowsWriteToPm = false;
  let resolvedStartParam: string | null = bodyStartParam ?? null;
  let authSource: 'eitaa' | 'demo' = 'eitaa';

  let resolvedDeviceId = deviceId;

  const demoAllowedOnServer =
    process.env.NEXT_PUBLIC_ENABLE_DEMO === 'true' &&
    (process.env.NODE_ENV !== 'production' ||
      process.env.ALLOW_DEMO_IN_PROD === 'true');

  if (initData && initData.trim().length > 0) {
    const validation = validateInitData(initData);
    if (!validation.ok) {
      return NextResponse.json(
        { code: validation.code, error: validation.message },
        { status: 401 }
      );
    }

    eitaaUserId = validation.user.id;
    firstName = validation.user.first_name ?? null;
    lastName = validation.user.last_name ?? null;
    allowsWriteToPm = Boolean(validation.user.allows_write_to_pm);
    resolvedStartParam = validation.startParam ?? resolvedStartParam;
    if (validation.deviceId) {
      resolvedDeviceId = validation.deviceId;
    }
  } else if (demo && demoAllowedOnServer) {
    authSource = 'demo';
    eitaaUserId = deriveIsolatedDemoUserId(deviceId);
    firstName = 'کاربر';
    lastName = 'آزمایشی';
    allowsWriteToPm = false;
  } else {
    return NextResponse.json(
      {
        code: 'INIT_DATA_REQUIRED',
        error: 'ورود تنها از طریق برنامک امکان‌پذیر است.',
      },
      { status: 401 }
    );
  }

  try {
    const upsertRes = await query<AuthenticatedUser>(
      `INSERT INTO users (eitaa_user_id, first_name, last_name, allows_write_to_pm, last_device_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (eitaa_user_id) DO UPDATE SET
         first_name = COALESCE(EXCLUDED.first_name, users.first_name),
         last_name = COALESCE(EXCLUDED.last_name, users.last_name),
         allows_write_to_pm = EXCLUDED.allows_write_to_pm,
         last_device_id = EXCLUDED.last_device_id
       RETURNING id, eitaa_user_id::bigint AS eitaa_user_id, first_name, last_name,
                 allows_write_to_pm, notifications_enabled, welcomed_at, last_device_id,
                 consent_accepted_at`,
      [eitaaUserId, firstName, lastName, allowsWriteToPm, resolvedDeviceId]
    );

    const userRow = upsertRes.rows[0];
    const user: AuthenticatedUser = {
      ...userRow,
      eitaa_user_id: Number(userRow.eitaa_user_id),
    };

    const token = signSessionToken({
      sub: user.id,
      eitaaUserId: user.eitaa_user_id,
      deviceId: resolvedDeviceId,
      isDemo: authSource === 'demo',
    });

    // Non-blocking one-time welcome message if allowed
    if (!user.welcomed_at && user.allows_write_to_pm) {
      void (async () => {
        const outcome = await sendEitaaMessage(
          user.eitaa_user_id,
          'به «ارج» خوش آمدید! عضویت و دسترسی به مطالب ویژه سازندگان محبوبتان اکنون آماده است.'
        );
        if (outcome === 'sent') {
          await query(`UPDATE users SET welcomed_at = now() WHERE id = $1`, [user.id]).catch(
            () => {}
          );
        }
      })();
    }

    void logAnalyticsEvent(user.id, 'auth_login', {
      source: authSource,
      startParam: resolvedStartParam,
    });

    return NextResponse.json({
      token,
      user,
      startParam: resolvedStartParam,
    });
  } catch (err) {
    console.error('[auth/eitaa] DB error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در اتصال به پایگاه داده.' },
      { status: 503 }
    );
  }
}
