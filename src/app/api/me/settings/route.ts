import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateSettingsSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'درخواست نامعتبر است.' },
      { status: 400 }
    );
  }

  const parsed = updateSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'مقدار تنظیمات نامعتبر است.' },
      { status: 400 }
    );
  }

  const { notifications_enabled, accept_consent } = parsed.data;

  try {
    const res = await query<{
      notifications_enabled: boolean;
      consent_accepted_at: string | null;
    }>(
      `UPDATE users
       SET notifications_enabled = COALESCE($1, notifications_enabled),
           consent_accepted_at = CASE WHEN $2 = true THEN COALESCE(consent_accepted_at, now()) ELSE consent_accepted_at END
       WHERE id = $3
       RETURNING notifications_enabled, consent_accepted_at`,
      [
        notifications_enabled ?? null,
        Boolean(accept_consent),
        auth.user.id,
      ]
    );

    return NextResponse.json({
      notifications_enabled: Boolean(res.rows[0]?.notifications_enabled),
      consent_accepted_at: res.rows[0]?.consent_accepted_at ?? null,
    });
  } catch (err) {
    console.error('[api/me/settings] PATCH error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ذخیره تنظیمات.' },
      { status: 500 }
    );
  }
}
