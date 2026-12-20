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

  try {
    const res = await query<{ notifications_enabled: boolean }>(
      `UPDATE users
       SET notifications_enabled = $1
       WHERE id = $2
       RETURNING notifications_enabled`,
      [parsed.data.notifications_enabled, auth.user.id]
    );

    return NextResponse.json({
      notifications_enabled: Boolean(res.rows[0]?.notifications_enabled),
    });
  } catch (err) {
    console.error('[api/me/settings] PATCH error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ذخیره تنظیمات.' },
      { status: 500 }
    );
  }
}
