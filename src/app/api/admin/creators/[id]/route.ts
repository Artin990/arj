import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { logAdminAudit, requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminAuth(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { code: 'INVALID_ID', error: 'شناسه سازنده نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const res = await query<{ id: string; title: string; slug: string }>(
      `DELETE FROM creators WHERE id = $1 RETURNING id, title, slug`,
      [id]
    );
    if (res.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'سازنده پیدا نشد.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await logAdminAudit({
      actor: auth.session.username,
      action: 'creator_deleted',
      targetType: 'creator',
      targetId: id,
      ip: auth.session.ip,
      meta: { title: res.rows[0].title, slug: res.rows[0].slug },
    });

    return NextResponse.json(
      { ok: true, id },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/creators DELETE] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در حذف سازنده.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
