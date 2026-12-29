import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * Permanently deletes the authenticated user's account and cascades all
 * owned data (subscriptions, orders, unlocks, likes, uploads, creator profile).
 */
export async function DELETE(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    await query(`DELETE FROM users WHERE id = $1`, [auth.user.id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/me/account] DELETE error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در حذف حساب کاربری.' },
      { status: 500 }
    );
  }
}
