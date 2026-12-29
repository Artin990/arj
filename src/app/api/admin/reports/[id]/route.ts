import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db';
import { logAdminAudit, requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();
const updateReportSchema = z.object({
  status: z.enum(['open', 'reviewed', 'dismissed']),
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
      { code: 'INVALID_ID', error: 'شناسه گزارش نامعتبر است.' },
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

  const parsed = updateReportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'VALIDATION_ERROR', error: 'وضعیت گزارش نامعتبر است.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const res = await query<{
      id: string;
      target_type: string;
      target_id: string;
      status: string;
    }>(
      `UPDATE content_reports
       SET status = $1
       WHERE id = $2
       RETURNING id, target_type, target_id, status`,
      [parsed.data.status, id]
    );
    if (res.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'گزارش پیدا نشد.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await logAdminAudit({
      actor: auth.session.username,
      action: `report_${parsed.data.status}`,
      targetType: 'report',
      targetId: id,
      ip: auth.session.ip,
      meta: {
        reportTargetType: res.rows[0].target_type,
        reportTargetId: res.rows[0].target_id,
      },
    });

    return NextResponse.json(
      { ok: true, report: res.rows[0] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/reports PATCH] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در بروزرسانی وضعیت گزارش.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
