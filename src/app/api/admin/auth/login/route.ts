import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  attachAdminCookie,
  checkAdminRateLimit,
  createAdminSession,
  getClientIp,
  logAdminAudit,
  recordAdminLoginAttempt,
  timingSafeEqualString,
  verifyAdminPassword,
} from '@/lib/admin-auth';
import { verifyTotpCode } from '@/lib/totp';

export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'کد اتنتیکیتور باید ۶ رقم باشد.'),
});

export async function POST(request: NextRequest) {
  const configuredUser = process.env.ADMIN_USERNAME?.trim() || '';
  const configuredHash = process.env.ADMIN_PASSWORD_HASH?.trim() || '';
  const configuredTotp = process.env.ADMIN_TOTP_SECRET?.trim() || '';

  if (
    !configuredUser ||
    !configuredHash ||
    !configuredTotp ||
    configuredHash === 'CHANGE_ME' ||
    configuredTotp === 'CHANGE_ME'
  ) {
    return NextResponse.json(
      {
        code: 'ADMIN_NOT_CONFIGURED',
        error:
          'پیکربندی امنیتی سوپرادمین انجام نشده است. دستور npm run admin:setup را اجرا کنید.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const ip = getClientIp(request);

  try {
    const rateLimit = await checkAdminRateLimit(ip);
    if (!rateLimit.allowed) {
      await logAdminAudit({
        actor: 'anonymous',
        action: 'admin_login_rate_limited',
        ip,
      });
      return NextResponse.json(
        {
          code: 'RATE_LIMITED',
          error:
            'تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر تلاش کنید.',
        },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: 'INVALID_INPUT',
          error: parsed.error.issues[0]?.message || 'ورودی نامعتبر است.',
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const { username, password, totpCode } = parsed.data;

    // Always run scrypt verification to prevent username timing side-channels
    const usernameOk = timingSafeEqualString(username, configuredUser);
    const passwordOk = verifyAdminPassword(password, configuredHash);
    // Only consume single-use TOTP replay window when primary credentials match
    const totpOk =
      usernameOk && passwordOk
        ? verifyTotpCode(configuredTotp, totpCode)
        : false;

    if (!usernameOk || !passwordOk || !totpOk) {
      await recordAdminLoginAttempt(ip, username, false);
      await logAdminAudit({
        actor: username,
        action: 'admin_login_failed',
        ip,
        meta: {
          reason: !usernameOk || !passwordOk ? 'credentials' : 'totp',
        },
      });
      return NextResponse.json(
        {
          code: 'INVALID_CREDENTIALS',
          error: 'نام کاربری، رمز عبور یا کد اتنتیکیتور اشتباه است.',
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await recordAdminLoginAttempt(ip, configuredUser, true);
    const { rawToken, csrfToken, expiresAt } = await createAdminSession({
      username: configuredUser,
      ip,
      userAgent: request.headers.get('user-agent'),
    });

    await logAdminAudit({
      actor: configuredUser,
      action: 'admin_login_success',
      ip,
    });

    const response = NextResponse.json(
      {
        ok: true,
        username: configuredUser,
        csrfToken,
        expiresAt: expiresAt.toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
    attachAdminCookie(response, rawToken, expiresAt);
    return response;
  } catch (err) {
    console.error('[admin/auth/login] error:', err);
    return NextResponse.json(
      { code: 'SERVER_ERROR', error: 'خطای داخلی در ورود سوپرادمین.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
