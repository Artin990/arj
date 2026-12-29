import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { logAdminAudit, requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();
const moderatePostSchema = z.object({
  moderationStatus: z.enum(['pending_review', 'approved', 'rejected']),
  moderationNote: z.string().trim().max(300).optional().nullable(),
});

export async function PATCH(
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'درخواست نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = moderatePostSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'VALIDATION_ERROR', error: 'وضعیت نظارت نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const res = await query<{
      id: string;
      title: string;
      moderation_status: string;
      moderation_note: string | null;
    }>(
      `UPDATE posts
       SET moderation_status = $1,
           moderation_note = $2
       WHERE id = $3
       RETURNING id, title, moderation_status, moderation_note`,
      [parsed.data.moderationStatus, parsed.data.moderationNote ?? null, id]
    );
    if (res.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'مطلب پیدا نشد.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await logAdminAudit({
      actor: auth.session.username,
      action:
        parsed.data.moderationStatus === 'approved'
          ? 'post_moderation_approved'
          : parsed.data.moderationStatus === 'rejected'
            ? 'post_moderation_rejected'
            : 'post_moderation_pending',
      targetType: 'post',
      targetId: id,
      ip: auth.session.ip,
      meta: {
        title: res.rows[0].title,
        moderationStatus: parsed.data.moderationStatus,
        moderationNote: parsed.data.moderationNote ?? null,
      },
    });

    return NextResponse.json(
      { ok: true, post: res.rows[0] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/posts PATCH] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ثبت نتیجه نظارت.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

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
