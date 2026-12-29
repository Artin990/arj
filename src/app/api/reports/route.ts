import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const createReportSchema = z.object({
  targetType: z.enum(['post', 'creator']),
  targetId: z.string().uuid(),
  reason: z.enum([
    'copyright',
    'forbidden_content',
    'fraud',
    'inappropriate_media',
    'other',
  ]),
  details: z.string().trim().max(500).optional().default(''),
});

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'درخواست نامعتبر است.' },
      { status: 400 }
    );
  }

  const parsed = createReportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: 'VALIDATION_ERROR', error: 'اطلاعات گزارش نامعتبر است.' },
      { status: 400 }
    );
  }

  const { targetType, targetId, reason, details } = parsed.data;

  try {
    const res = await query<{ id: string }>(
      `INSERT INTO content_reports (reporter_user_id, target_type, target_id, reason, details)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [auth.user.id, targetType, targetId, reason, details || null]
    );

    void logAnalyticsEvent(auth.user.id, 'content_reported', {
      reportId: res.rows[0].id,
      targetType,
      targetId,
      reason,
    });

    return NextResponse.json(
      { ok: true, id: res.rows[0].id },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/reports] POST error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ثبت گزارش تخلف.' },
      { status: 500 }
    );
  }
}
