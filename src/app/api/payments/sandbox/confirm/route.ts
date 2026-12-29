import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withTransaction } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const confirmSchema = z.object({
  orderId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  // Strictly gated behind SANDBOX_MODE=true
  if (process.env.SANDBOX_MODE !== 'true') {
    return NextResponse.json(
      { code: 'NOT_FOUND', error: 'Not found' },
      { status: 404 }
    );
  }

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

  const parsed = confirmSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'شناسه سفارش نامعتبر است.' },
      { status: 400 }
    );
  }

  const { orderId } = parsed.data;

  try {
    const result = await withTransaction(async (client) => {
      const orderRes = await client.query<{
        id: string;
        user_id: string;
        creator_id: string;
        target_type: 'tier' | 'post' | 'tip';
        target_id: string | null;
        status: string;
      }>(
        `SELECT id, user_id, creator_id, target_type, target_id, status
         FROM orders
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [orderId, auth.user.id]
      );

      if (orderRes.rowCount === 0) {
        return null;
      }

      const order = orderRes.rows[0];
      if (order.status === 'paid') {
        return order;
      }

      await client.query(
        `UPDATE orders SET status = 'paid', gateway_ref = 'SANDBOX_DEV_ONLY' WHERE id = $1`,
        [order.id]
      );

      if (order.target_type === 'tier' && order.target_id) {
        const tierRes = await client.query<{ duration_days: number }>(
          `SELECT duration_days FROM tiers WHERE id = $1`,
          [order.target_id]
        );
        const days = tierRes.rows[0]?.duration_days || 30;
        await client.query(
          `UPDATE subscriptions
           SET status = 'expired'
           WHERE user_id = $1 AND creator_id = $2 AND status = 'active'`,
          [auth.user.id, order.creator_id]
        );
        await client.query(
          `INSERT INTO subscriptions (user_id, creator_id, tier_id, starts_at, expires_at, status)
           VALUES ($1, $2, $3, now(), now() + ($4 || ' days')::interval, 'active')`,
          [auth.user.id, order.creator_id, order.target_id, String(days)]
        );
      } else if (order.target_type === 'post' && order.target_id) {
        await client.query(
          `INSERT INTO post_unlocks (user_id, post_id, order_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, post_id) DO NOTHING`,
          [auth.user.id, order.target_id, order.id]
        );
      }

      return { ...order, status: 'paid' };
    });

    if (!result) {
      return NextResponse.json(
        { code: 'ORDER_NOT_FOUND', error: 'سفارش یافت نشد.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      sandbox: true,
      status: 'paid',
      orderId: result.id,
    });
  } catch (err) {
    console.error('[api/payments/sandbox/confirm] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در تأیید سفارش آزمایشی.' },
      { status: 500 }
    );
  }
}
