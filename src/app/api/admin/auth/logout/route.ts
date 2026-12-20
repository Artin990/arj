import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  clearAdminCookie,
  logAdminAudit,
  requireAdminAuth,
  revokeAdminSessionByToken,
} from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await requireAdminAuth(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const rawToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (rawToken) {
    await revokeAdminSessionByToken(rawToken);
  }

  await logAdminAudit({
    actor: auth.session.username,
    action: 'admin_logout',
    ip: auth.session.ip,
  });

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  clearAdminCookie(response);
  return response;
}
