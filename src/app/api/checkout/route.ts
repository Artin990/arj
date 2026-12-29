import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query, withTransaction, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { buildCreatorLink, buildShareUrl } from '@/lib/format';

export const dynamic = 'force-dynamic';

const checkoutSchema = z.object({
  creatorId: z.string().uuid(),
  targetType: z.enum(['tier', 'post', 'tip']),
  targetId: z.string().uuid().optional().nullable(),
  amount: z.number().int().min(10000).max(50000000).optional(),
  couponCode: z.string().trim().max(64).optional().nullable(),
});

export async function POST(request: NextRequest) {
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

  const parsed = checkoutSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'اطلاعات سفارش نامعتبر است.' },
      { status: 400 }
    );
  }

  const { creatorId, targetType, targetId, amount, couponCode } = parsed.data;
  const { user } = auth;

  try {
    // 1. Load creator (including verification_status for Clause 14 KYC compliance)
    const creatorRes = await query<{
      id: string;
      slug: string;
      title: string;
      verification_status: 'pending' | 'verified' | 'rejected';
    }>(
      `SELECT id, slug, title, verification_status FROM creators WHERE id = $1 LIMIT 1`,
      [creatorId]
    );
    if (creatorRes.rowCount === 0) {
      return NextResponse.json(
        { code: 'CREATOR_NOT_FOUND', error: 'سازنده یافت نشد.' },
        { status: 404 }
      );
    }
    const creator = creatorRes.rows[0];
    if (creator.verification_status !== 'verified') {
      return NextResponse.json(
        {
          code: 'CREATOR_NOT_VERIFIED',
          error:
            'این سازنده هنوز احراز هویت فروشندگی را تکمیل نکرده است و امکان ثبت سفارش مالی برای آن فعال نیست.',
        },
        { status: 403 }
      );
    }

    // 2. Resolve target and gross amount
    let grossAmount = 0;
    let targetTitle = 'حمایت اختیاری';
    let durationDays = 30;
    let resolvedTargetId: string | null = null;

    if (targetType === 'tier') {
      if (!targetId) {
        return NextResponse.json(
          { code: 'TARGET_REQUIRED', error: 'سطح عضویت انتخاب نشده است.' },
          { status: 400 }
        );
      }
      const tierRes = await query<{
        id: string;
        title: string;
        price_toman: string;
        duration_days: number;
      }>(
        `SELECT id, title, price_toman::bigint AS price_toman, duration_days
         FROM tiers
         WHERE id = $1 AND creator_id = $2 AND is_active = true
         LIMIT 1`,
        [targetId, creatorId]
      );
      if (tierRes.rowCount === 0) {
        return NextResponse.json(
          { code: 'TIER_NOT_FOUND', error: 'سطح عضویت یافت نشد.' },
          { status: 404 }
        );
      }
      grossAmount = Number(tierRes.rows[0].price_toman);
      targetTitle = tierRes.rows[0].title;
      durationDays = Number(tierRes.rows[0].duration_days) || 30;
      resolvedTargetId = tierRes.rows[0].id;
    } else if (targetType === 'post') {
      if (!targetId) {
        return NextResponse.json(
          { code: 'TARGET_REQUIRED', error: 'مطلب انتخاب نشده است.' },
          { status: 400 }
        );
      }
      const postRes = await query<{
        id: string;
        title: string;
        single_price_toman: string | null;
      }>(
        `SELECT id, title, single_price_toman::bigint AS single_price_toman
         FROM posts
         WHERE id = $1 AND creator_id = $2 AND access_type = 'single'
         LIMIT 1`,
        [targetId, creatorId]
      );
      if (postRes.rowCount === 0 || postRes.rows[0].single_price_toman == null) {
        return NextResponse.json(
          { code: 'POST_NOT_FOUND', error: 'مطلب قابل خرید یافت نشد.' },
          { status: 404 }
        );
      }
      grossAmount = Number(postRes.rows[0].single_price_toman);
      targetTitle = postRes.rows[0].title;
      resolvedTargetId = postRes.rows[0].id;
    } else {
      if (!amount || amount < 10000) {
        return NextResponse.json(
          { code: 'INVALID_AMOUNT', error: 'حداقل مبلغ حمایت ۱۰٬۰۰۰ تومان است.' },
          { status: 400 }
        );
      }
      grossAmount = amount;
      targetTitle = 'حمایت اختیاری';
    }

    // 3. Validate optional coupon
    let appliedCouponId: string | null = null;
    let appliedCouponCode: string | null = null;
    let discountAmount = 0;

    if (couponCode && couponCode.trim().length > 0) {
      const normalized = couponCode.trim().toUpperCase();
      const couponRes = await query<{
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
         FROM coupons WHERE UPPER(code) = $1 LIMIT 1`,
        [normalized]
      );

      if (couponRes.rowCount === 0) {
        return NextResponse.json(
          { code: 'INVALID_COUPON', error: 'کد تخفیف نامعتبر است.' },
          { status: 400 }
        );
      }

      const c = couponRes.rows[0];
      const expired = c.expires_at && new Date(c.expires_at).getTime() <= Date.now();
      if (
        !c.is_active ||
        expired ||
        c.used_count >= c.max_uses ||
        (c.creator_id && c.creator_id !== creatorId)
      ) {
        return NextResponse.json(
          { code: 'INVALID_COUPON', error: 'کد تخفیف قابل استفاده نیست.' },
          { status: 400 }
        );
      }

      appliedCouponId = c.id;
      appliedCouponCode = c.code;
      discountAmount = Math.floor((grossAmount * Number(c.discount_percent)) / 100);
    }

    const netAmount = Math.max(0, grossAmount - discountAmount);

    // 4. Immediate activation when netAmount === 0 (e.g., REVIEW100)
    if (netAmount === 0) {
      let order;
      try {
        order = await withTransaction(async (client) => {
          if (appliedCouponId) {
            const couponInc = await client.query(
              `UPDATE coupons
               SET used_count = used_count + 1
               WHERE id = $1
                 AND is_active = true
                 AND (expires_at IS NULL OR expires_at > now())
                 AND used_count < max_uses
               RETURNING id`,
              [appliedCouponId]
            );
            if (couponInc.rowCount === 0) {
              throw new Error('COUPON_EXHAUSTED');
            }
          }

        const orderRes = await client.query(
          `INSERT INTO orders
            (user_id, creator_id, target_type, target_id, gross_amount_toman, discount_amount_toman, net_amount_toman, coupon_code, status)
           VALUES ($1, $2, $3, $4, $5, $6, 0, $7, 'paid')
           RETURNING id, target_type, target_id, gross_amount_toman::bigint AS gross_amount_toman,
                     discount_amount_toman::bigint AS discount_amount_toman,
                     net_amount_toman::bigint AS net_amount_toman, coupon_code, status, created_at`,
          [
            user.id,
            creatorId,
            targetType,
            resolvedTargetId,
            grossAmount,
            discountAmount,
            appliedCouponCode,
          ]
        );
        const createdOrder = orderRes.rows[0];

        if (targetType === 'tier' && resolvedTargetId) {
          await client.query(
            `UPDATE subscriptions
             SET status = 'expired'
             WHERE user_id = $1 AND creator_id = $2 AND status = 'active'`,
            [user.id, creatorId]
          );
          await client.query(
            `INSERT INTO subscriptions (user_id, creator_id, tier_id, starts_at, expires_at, status)
             VALUES ($1, $2, $3, now(), now() + ($4 || ' days')::interval, 'active')`,
            [user.id, creatorId, resolvedTargetId, String(durationDays)]
          );
        } else if (targetType === 'post' && resolvedTargetId) {
          await client.query(
            `INSERT INTO post_unlocks (user_id, post_id, order_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id, post_id) DO NOTHING`,
            [user.id, resolvedTargetId, createdOrder.id]
          );
        }

        return createdOrder;
      });
      } catch (txErr) {
        if (txErr instanceof Error && txErr.message === 'COUPON_EXHAUSTED') {
          return NextResponse.json(
            { code: 'INVALID_COUPON', error: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.' },
            { status: 400 }
          );
        }
        throw txErr;
      }

      void logAnalyticsEvent(user.id, 'checkout_paid', {
        orderId: order.id,
        creatorId,
        targetType,
        couponCode: appliedCouponCode,
      });

      const supporterName =
        [user.first_name, user.last_name].filter(Boolean).join(' ') || 'حامی ارج';
      const creatorLink = buildCreatorLink(creator.slug, 'حمایت در ارج');
      const shareUrl = buildShareUrl(
        creatorLink,
        `من در «ارج» حامی «${creator.title}» شدم.`
      );

      return NextResponse.json({
        status: 'paid',
        order: {
          ...order,
          gross_amount_toman: Number(order.gross_amount_toman),
          discount_amount_toman: Number(order.discount_amount_toman),
          net_amount_toman: Number(order.net_amount_toman),
        },
        supporterCard: {
          creatorTitle: creator.title,
          creatorSlug: creator.slug,
          targetType,
          targetId: resolvedTargetId,
          targetTitle,
          supporterName,
          createdAt: order.created_at,
          shareUrl,
        },
      });
    }

    // 5. Enamad & Seller Verification Compliance (Clause 14)
    if (process.env.REAL_GATEWAY_ENABLED !== 'true') {
      return NextResponse.json(
        {
          code: 'REVIEW_MODE_COUPON_ONLY',
          message:
            'درگاه پرداخت ریالی پس از تأیید اینماد فعال می‌شود. برای ارزیابی از کد تخفیف REVIEW100 استفاده کنید.',
        },
        { status: 400 }
      );
    }

    // 6. Live gateway mode: require configured external gateway URL (no broken self-redirect)
    const gatewayBaseUrl = process.env.PAYMENT_GATEWAY_BASE_URL?.trim();
    if (!gatewayBaseUrl) {
      return NextResponse.json(
        {
          code: 'GATEWAY_NOT_CONFIGURED',
          error: 'درگاه پرداخت بانکی هنوز پیکربندی نشده است.',
        },
        { status: 503 }
      );
    }

    const pendingRes = await query<{ id: string }>(
      `INSERT INTO orders
        (user_id, creator_id, target_type, target_id, gross_amount_toman, discount_amount_toman, net_amount_toman, coupon_code, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
       RETURNING id`,
      [
        user.id,
        creatorId,
        targetType,
        resolvedTargetId,
        grossAmount,
        discountAmount,
        netAmount,
        appliedCouponCode,
      ]
    );

    const orderId = pendingRes.rows[0].id;
    const invoiceUrl = `${gatewayBaseUrl.replace(/\/$/, '')}/pay?orderId=${encodeURIComponent(orderId)}`;

    void logAnalyticsEvent(user.id, 'checkout_pending', {
      orderId,
      creatorId,
      targetType,
      netAmount,
    });

    return NextResponse.json({
      status: 'pending',
      orderId,
      invoiceUrl,
    });
  } catch (err) {
    console.error('[api/checkout] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ثبت سفارش.' },
      { status: 500 }
    );
  }
}
