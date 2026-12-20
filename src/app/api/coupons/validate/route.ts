import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const validateCouponSchema = z.object({
  code: z.string().trim().min(1).max(64),
  grossAmount: z.number().int().min(0),
  creatorId: z.string().uuid().optional().nullable(),
});

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { valid: false, error: 'درخواست نامعتبر است.' },
      { status: 400 }
    );
  }

  const parsed = validateCouponSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { valid: false, error: 'کد تخفیف یا مبلغ نامعتبر است.' },
      { status: 400 }
    );
  }

  const { code, grossAmount, creatorId } = parsed.data;
  const normalizedCode = code.trim().toUpperCase();

  try {
    const res = await query<{
      id: string;
      code: string;
      creator_id: string | null;
      discount_percent: number;
      max_uses: number;
      used_count: number;
      expires_at: string | null;
      is_active: boolean;
    }>(
      `SELECT id, code, creator_id, discount_percent, max_uses, used_count, expires_at, is_active
       FROM coupons
       WHERE UPPER(code) = $1
       LIMIT 1`,
      [normalizedCode]
    );

    if (res.rowCount === 0) {
      return NextResponse.json({
        valid: false,
        discountPercent: 0,
        discountAmount: 0,
        netAmount: grossAmount,
        error: 'کد تخفیف یافت نشد.',
      });
    }

    const coupon = res.rows[0];
    if (!coupon.is_active) {
      return NextResponse.json({
        valid: false,
        discountPercent: 0,
        discountAmount: 0,
        netAmount: grossAmount,
        error: 'کد تخفیف غیرفعال است.',
      });
    }

    if (coupon.creator_id && creatorId && coupon.creator_id !== creatorId) {
      return NextResponse.json({
        valid: false,
        discountPercent: 0,
        discountAmount: 0,
        netAmount: grossAmount,
        error: 'این کد برای این سازنده معتبر نیست.',
      });
    }

    if (coupon.used_count >= coupon.max_uses) {
      return NextResponse.json({
        valid: false,
        discountPercent: 0,
        discountAmount: 0,
        netAmount: grossAmount,
        error: 'ظرفیت کد تخفیف تکمیل شده است.',
      });
    }

    if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({
        valid: false,
        discountPercent: 0,
        discountAmount: 0,
        netAmount: grossAmount,
        error: 'کد تخفیف منقضی شده است.',
      });
    }

    const discountPercent = Number(coupon.discount_percent);
    const discountAmount = Math.floor((grossAmount * discountPercent) / 100);
    const netAmount = Math.max(0, grossAmount - discountAmount);

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discountPercent,
      discountAmount,
      netAmount,
    });
  } catch (err) {
    console.error('[api/coupons/validate] error:', err);
    return NextResponse.json(
      { valid: false, error: 'خطا در بررسی کد تخفیف.' },
      { status: 500 }
    );
  }
}
