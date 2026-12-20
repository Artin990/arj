import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { logAdminAudit, requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();
const patchSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminAuth(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { code: 'INVALID_ID', error: 'شناسه کد تخفیف نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'INVALID_INPUT', error: 'ورودی نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const res = await query<{ id: string; code: string; is_active: boolean }>(
      `UPDATE coupons SET is_active = $2 WHERE id = $1 RETURNING id, code, is_active`,
      [id, parsed.data.isActive]
    );
    if (res.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'کد تخفیف پیدا نشد.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await logAdminAudit({
      actor: auth.session.username,
      action: parsed.data.isActive ? 'coupon_activated' : 'coupon_deactivated',
      targetType: 'coupon',
      targetId: id,
      ip: auth.session.ip,
      meta: { code: res.rows[0].code },
    });

    return NextResponse.json(
      { ok: true, coupon: res.rows[0] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/coupons PATCH] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در بروزرسانی کد تخفیف.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
