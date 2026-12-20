import { NextRequest, NextResponse } from 'next/server';
import { withTransaction, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    await withTransaction(async (client) => {
      await client.query(`DELETE FROM post_unlocks WHERE user_id = $1`, [
        auth.user.id,
      ]);
      await client.query(`DELETE FROM subscriptions WHERE user_id = $1`, [
        auth.user.id,
      ]);
      await client.query(`DELETE FROM orders WHERE user_id = $1`, [auth.user.id]);
    });

    void logAnalyticsEvent(auth.user.id, 'demo_reset', {});

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/demo/reset] POST error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در بازنشانی داده‌ها.' },
      { status: 500 }
    );
  }
}
