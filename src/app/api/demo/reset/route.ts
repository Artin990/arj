import { NextRequest, NextResponse } from 'next/server';
import { withTransaction, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO !== 'true') {
    return NextResponse.json(
      { code: 'DEMO_DISABLED', error: 'حالت دمو غیرفعال است.' },
      { status: 403 }
    );
  }

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  if (!auth.isDemo) {
    return NextResponse.json(
      { code: 'FORBIDDEN', error: 'بازنشانی فقط در حالت دمو مجاز است.' },
      { status: 403 }
    );
  }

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
