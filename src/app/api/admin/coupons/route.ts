import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { logAdminAudit, requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'کد تخفیف حداقل ۳ کاراکتر است.')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'کد تخفیف فقط شامل حروف انگلیسی، عدد، - و _ است.'),
  discountPercent: z.coerce.number().int().min(1).max(100),
  maxUses: z.coerce.number().int().min(1).max(100000),
  creatorId: z.string().uuid().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdminAuth(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createCouponSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: 'INVALID_INPUT',
        error: parsed.error.issues[0]?.message || 'اطلاعات کد تخفیف نامعتبر است.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const codeUpper = parsed.data.code.toUpperCase();

  try {
    const res = await query<{ id: string; code: string }>(
      `INSERT INTO coupons (code, creator_id, discount_percent, max_uses, expires_at, is_active)
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING id, code`,
      [
        codeUpper,
        parsed.data.creatorId ?? null,
        parsed.data.discountPercent,
        parsed.data.maxUses,
        parsed.data.expiresAt ?? null,
      ]
    );

    await logAdminAudit({
      actor: auth.session.username,
      action: 'coupon_created',
      targetType: 'coupon',
      targetId: res.rows[0].id,
      ip: auth.session.ip,
      meta: {
        code: codeUpper,
        discountPercent: parsed.data.discountPercent,
        maxUses: parsed.data.maxUses,
      },
    });

    return NextResponse.json(
      { ok: true, id: res.rows[0].id, code: res.rows[0].code },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return NextResponse.json(
        { code: 'DUPLICATE_COUPON', error: 'این کد تخفیف قبلاً ثبت شده است.' },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    console.error('[admin/coupons POST] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ایجاد کد تخفیف.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
