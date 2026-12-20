import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      authenticated: true,
      username: auth.session.username,
      csrfToken: auth.session.csrfToken,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
