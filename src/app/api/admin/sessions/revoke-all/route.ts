import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  clearAdminCookie,
  logAdminAudit,
  requireAdminAuth,
} from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await requireAdminAuth(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  try {
    const res = await query(
      `UPDATE admin_sessions SET revoked_at = now() WHERE revoked_at IS NULL`
    );

    await logAdminAudit({
      actor: auth.session.username,
      action: 'admin_revoke_all_sessions',
      ip: auth.session.ip,
      meta: { revokedCount: res.rowCount ?? 0 },
    });

    const response = NextResponse.json(
      { ok: true, revokedCount: res.rowCount ?? 0 },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
    clearAdminCookie(response);
    return response;
  } catch (err) {
    console.error('[admin/sessions/revoke-all] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در لغو نشست‌ها.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
