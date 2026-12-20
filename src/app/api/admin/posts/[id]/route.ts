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
      { code: 'INVALID_ID', error: 'شناسه مطلب نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const res = await query<{ id: string; title: string; creator_id: string }>(
      `DELETE FROM posts WHERE id = $1 RETURNING id, title, creator_id`,
      [id]
    );
    if (res.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'مطلب پیدا نشد.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await logAdminAudit({
      actor: auth.session.username,
      action: 'post_deleted',
      targetType: 'post',
      targetId: id,
      ip: auth.session.ip,
      meta: { title: res.rows[0].title, creator_id: res.rows[0].creator_id },
    });

    return NextResponse.json(
      { ok: true, id },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/posts DELETE] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در حذف مطلب.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
