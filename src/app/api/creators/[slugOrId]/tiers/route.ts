import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { upsertTierSchema } from '@/lib/validators';
import { evaluateContentSafety } from '@/lib/moderation';
import { logModerationEvent } from '@/lib/moderation-server';
import { getClientIp } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slugOrId: string }> }
) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { slugOrId } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'درخواست نامعتبر است.' },
      { status: 400 }
    );
  }

  const parsed = upsertTierSchema.safeParse(rawBody);
  if (!parsed.success) {
    const rawObj = rawBody as { title?: string; description?: string } | null;
    if (rawObj && (rawObj.title || rawObj.description)) {
      const safety = evaluateContentSafety(
        `${rawObj.title || ''} ${rawObj.description || ''}`
      );
      if (!safety.allowed) {
        await logModerationEvent({
          userId: auth.user.id,
          source: 'tier_upsert',
          action: 'blocked',
          reasonCode: safety.reasonCode || 'FORBIDDEN_TIER_CONTENT',
          severity: safety.severity || 'medium',
          matchedCategory: safety.category || 'forbidden_commercial',
          excerpt: `${rawObj.title || ''} — ${rawObj.description || ''}`,
          ipAddress: getClientIp(request),
          meta: { matchedRule: safety.matchedRule },
        });
      }
    }
    return NextResponse.json(
      {
        code: 'VALIDATION_ERROR',
        error: parsed.error.issues[0]?.message || 'اطلاعات سطح عضویت نامعتبر است.',
      },
      { status: 400 }
    );
  }

  try {
    const creatorRes = await query<{ id: string; owner_user_id: string }>(
      `SELECT id, owner_user_id FROM creators WHERE id::text = $1 OR slug = $1 LIMIT 1`,
      [slugOrId]
    );
    if (creatorRes.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'سازنده یافت نشد.' },
        { status: 404 }
      );
    }
    const creator = creatorRes.rows[0];
    if (creator.owner_user_id !== auth.user.id) {
      return NextResponse.json(
        { code: 'FORBIDDEN', error: 'دسترسی غیرمجاز.' },
        { status: 403 }
      );
    }

    const { id, title, description, priceToman, durationDays, sortOrder } =
      parsed.data;

    let savedTier;
    if (id) {
      const updateRes = await query(
        `UPDATE tiers
         SET title = $1, description = $2, price_toman = $3, duration_days = $4, sort_order = $5
         WHERE id = $6 AND creator_id = $7
         RETURNING id, creator_id, title, description, price_toman::bigint AS price_toman, duration_days, sort_order, is_active`,
        [title, description, priceToman, durationDays, sortOrder, id, creator.id]
      );
      if (updateRes.rowCount === 0) {
        return NextResponse.json(
          { code: 'TIER_NOT_FOUND', error: 'سطح عضویت یافت نشد.' },
          { status: 404 }
        );
      }
      savedTier = updateRes.rows[0];
    } else {
      const countRes = await query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM tiers WHERE creator_id = $1 AND is_active = true`,
        [creator.id]
      );
      if (Number(countRes.rows[0]?.count || 0) >= 3) {
        return NextResponse.json(
          { code: 'MAX_TIERS', error: 'حداکثر ۳ سطح عضویت فعال مجاز است.' },
          { status: 400 }
        );
      }

      const insertRes = await query(
        `INSERT INTO tiers (creator_id, title, description, price_toman, duration_days, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING id, creator_id, title, description, price_toman::bigint AS price_toman, duration_days, sort_order, is_active`,
        [creator.id, title, description, priceToman, durationDays, sortOrder]
      );
      savedTier = insertRes.rows[0];
    }

    const allTiersRes = await query(
      `SELECT id, creator_id, title, description, price_toman::bigint AS price_toman, duration_days, sort_order, is_active
       FROM tiers
       WHERE creator_id = $1 AND is_active = true
       ORDER BY sort_order ASC, price_toman ASC`,
      [creator.id]
    );

    return NextResponse.json({
      tier: { ...savedTier, price_toman: Number(savedTier.price_toman) },
      tiers: allTiersRes.rows.map((t) => ({
        ...t,
        price_toman: Number(t.price_toman),
      })),
    });
  } catch (err) {
    console.error('[api/creators/tiers] POST error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ذخیره سطح عضویت.' },
      { status: 500 }
    );
  }
}
