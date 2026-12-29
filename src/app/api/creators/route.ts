import { NextRequest, NextResponse } from 'next/server';
import { query, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { createCreatorSchema } from '@/lib/validators';
import { evaluateContentSafety } from '@/lib/moderation';
import { logModerationEvent } from '@/lib/moderation-server';
import { getClientIp } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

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

  const parsed = createCreatorSchema.safeParse(rawBody);
  if (!parsed.success) {
    const rawObj = rawBody as {
      slug?: string;
      title?: string;
      bio?: string;
      eitaaChannelUrl?: string;
    } | null;
    if (rawObj && (rawObj.slug || rawObj.title || rawObj.bio || rawObj.eitaaChannelUrl)) {
      const safety = evaluateContentSafety(
        `${rawObj.slug || ''} ${rawObj.title || ''} ${rawObj.bio || ''} ${rawObj.eitaaChannelUrl || ''}`
      );
      if (!safety.allowed) {
        await logModerationEvent({
          userId: auth.user.id,
          source: 'creator_create',
          action: 'blocked',
          reasonCode: safety.reasonCode || 'FORBIDDEN_CREATOR_CONTENT',
          severity: safety.severity || 'high',
          matchedCategory: safety.category || 'forbidden_commercial',
          excerpt: `${rawObj.slug || ''} — ${rawObj.title || ''} — ${rawObj.bio || ''}`,
          ipAddress: getClientIp(request),
          meta: { matchedRule: safety.matchedRule },
        });
      }
    }
    return NextResponse.json(
      {
        code: 'VALIDATION_ERROR',
        error: parsed.error.issues[0]?.message || 'اطلاعات واردشده نامعتبر است.',
      },
      { status: 400 }
    );
  }

  const { slug, title, bio, category, eitaaChannelUrl } = parsed.data;

  try {
    const existingOwner = await query(
      `SELECT id FROM creators WHERE owner_user_id = $1 LIMIT 1`,
      [auth.user.id]
    );
    if ((existingOwner.rowCount ?? 0) > 0) {
      return NextResponse.json(
        { code: 'ALREADY_CREATOR', error: 'شما قبلاً صفحه سازنده ایجاد کرده‌اید.' },
        { status: 409 }
      );
    }

    const res = await query(
      `INSERT INTO creators
        (owner_user_id, slug, title, bio, category, eitaa_channel_url, accepted_terms_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       RETURNING id, owner_user_id, slug, title, bio, category, eitaa_channel_url, avatar_url, accepted_terms_at, created_at`,
      [auth.user.id, slug, title, bio, category, eitaaChannelUrl]
    );

    const creator = res.rows[0];
    void logAnalyticsEvent(auth.user.id, 'creator_created', {
      creatorId: creator.id,
      category,
    });

    return NextResponse.json({ creator }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return NextResponse.json(
        { code: 'SLUG_TAKEN', error: 'این شناسه قبلاً ثبت شده است.' },
        { status: 409 }
      );
    }
    console.error('[api/creators] POST error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ایجاد صفحه سازنده.' },
      { status: 500 }
    );
  }
}
