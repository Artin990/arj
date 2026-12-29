import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { logAdminAudit, requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();
const verifyCreatorSchema = z.object({
  verificationStatus: z.enum(['pending', 'verified', 'rejected']),
  verificationNote: z.string().trim().max(300).optional().nullable(),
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
      { code: 'INVALID_ID', error: 'شناسه سازنده نامعتبر است.' },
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

  const parsed = verifyCreatorSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'VALIDATION_ERROR', error: 'وضعیت احراز هویت نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const res = await query<{
      id: string;
      slug: string;
      title: string;
      verification_status: string;
      verification_note: string | null;
    }>(
      `UPDATE creators
       SET verification_status = $1,
           verification_note = $2
       WHERE id = $3
       RETURNING id, slug, title, verification_status, verification_note`,
      [parsed.data.verificationStatus, parsed.data.verificationNote ?? null, id]
    );

    if (res.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'سازنده پیدا نشد.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await logAdminAudit({
      actor: auth.session.username,
      action: 'creator_verification_updated',
      targetType: 'creator',
      targetId: id,
      ip: auth.session.ip,
      meta: {
        verificationStatus: parsed.data.verificationStatus,
        verificationNote: parsed.data.verificationNote ?? null,
      },
    });

    return NextResponse.json(
      { ok: true, creator: res.rows[0] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/creators PATCH] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در بروزرسانی وضعیت احراز هویت.' },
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
