import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateCreatorSchema } from '@/lib/validators';
import { evaluateContentSafety } from '@/lib/moderation';
import { logModerationEvent } from '@/lib/moderation-server';
import { getClientIp } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slugOrId: string }> }
) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { slugOrId } = await context.params;
  const isUuid = UUID_REGEX.test(slugOrId);

  try {
    const creatorRes = await query(
      isUuid
        ? `SELECT id, owner_user_id, slug, title, bio, category, eitaa_channel_url, avatar_url, verification_status, created_at
           FROM creators WHERE id = $1 LIMIT 1`
        : `SELECT id, owner_user_id, slug, title, bio, category, eitaa_channel_url, avatar_url, verification_status, created_at
           FROM creators WHERE slug = $1 LIMIT 1`,
      [slugOrId]
    );

    if (creatorRes.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'سازنده یافت نشد.' },
        { status: 404 }
      );
    }

    const creator = creatorRes.rows[0];

    const [tiersRes, postsRes, subRes, unlocksRes] = await Promise.all([
      query(
        `SELECT id, creator_id, title, description, price_toman::bigint AS price_toman,
                duration_days, sort_order, is_active
         FROM tiers
         WHERE creator_id = $1 AND is_active = true
         ORDER BY sort_order ASC, price_toman ASC`,
        [creator.id]
      ),
      // FAIL-CLOSED: strictly omit body_md and attachment_url from creator post listings
      query(
        `SELECT id, creator_id, access_type, content_category, moderation_status, cover_image_url, min_tier_id,
                single_price_toman::bigint AS single_price_toman,
                title, teaser_md, is_screen_protected, likes_count, created_at,
                (attachment_url IS NOT NULL) AS has_attachment
         FROM posts
         WHERE creator_id = $1
           AND (moderation_status = 'approved' OR $2 = true)
         ORDER BY created_at DESC`,
        [creator.id, creator.owner_user_id === auth.user.id]
      ),
      query(
        `SELECT s.id, s.tier_id, s.starts_at, s.expires_at, s.status,
                t.title AS tier_title, t.price_toman::bigint AS tier_price_toman
         FROM subscriptions s
         JOIN tiers t ON t.id = s.tier_id
         WHERE s.user_id = $1 AND s.creator_id = $2
           AND s.status = 'active' AND s.expires_at > now()
         ORDER BY t.price_toman DESC, s.expires_at DESC
         LIMIT 1`,
        [auth.user.id, creator.id]
      ),
      query<{ post_id: string }>(
        `SELECT post_id FROM post_unlocks WHERE user_id = $1`,
        [auth.user.id]
      ),
    ]);

    const activeSubscription = subRes.rows[0]
      ? {
          ...subRes.rows[0],
          tier_price_toman: Number(subRes.rows[0].tier_price_toman),
        }
      : null;

    const unlockedPostIds = new Set(unlocksRes.rows.map((r) => r.post_id));
    const tiersById = new Map(
      tiersRes.rows.map((t) => [t.id as string, Number(t.price_toman)])
    );
    const isOwner = creator.owner_user_id === auth.user.id;

    const posts = postsRes.rows.map((p) => {
      let isUnlocked = isOwner || p.access_type === 'free';
      if (!isUnlocked && p.access_type === 'tier' && activeSubscription) {
        const minPrice = p.min_tier_id ? tiersById.get(p.min_tier_id) ?? 0 : 0;
        if (activeSubscription.tier_price_toman >= minPrice) {
          isUnlocked = true;
        }
      }
      if (!isUnlocked && p.access_type === 'single' && unlockedPostIds.has(p.id)) {
        isUnlocked = true;
      }

      return {
        id: p.id,
        creator_id: p.creator_id,
        access_type: p.access_type,
        content_category: p.content_category || 'article',
        cover_image_url: p.cover_image_url || null,
        min_tier_id: p.min_tier_id,
        single_price_toman:
          p.single_price_toman != null ? Number(p.single_price_toman) : null,
        title: p.title,
        teaser_md: p.teaser_md,
        is_screen_protected: p.is_screen_protected,
        likes_count: p.likes_count,
        created_at: p.created_at,
        has_attachment: Boolean(p.has_attachment),
        unlocked: isUnlocked,
      };
    });

    // Omit internal owner_user_id from public response (audit #15)
    const publicCreator = {
      id: creator.id,
      slug: creator.slug,
      title: creator.title,
      bio: creator.bio,
      category: creator.category,
      eitaa_channel_url: creator.eitaa_channel_url,
      avatar_url: creator.avatar_url,
      verification_status: creator.verification_status || 'pending',
      created_at: creator.created_at,
    };

    return NextResponse.json({
      creator: publicCreator,
      tiers: tiersRes.rows.map((t) => ({
        ...t,
        price_toman: Number(t.price_toman),
      })),
      posts,
      activeSubscription,
      isOwner,
    });
  } catch (err) {
    console.error('[api/creators/slugOrId] GET error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در دریافت صفحه سازنده.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slugOrId: string }> }
) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { slugOrId } = await context.params;
  const isUuid = UUID_REGEX.test(slugOrId);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: 'INVALID_BODY', error: 'درخواست نامعتبر است.' },
      { status: 400 }
    );
  }

  const parsed = updateCreatorSchema.safeParse(rawBody);
  if (!parsed.success) {
    const rawObj = rawBody as {
      title?: string;
      bio?: string;
      eitaaChannelUrl?: string;
    } | null;
    if (rawObj && (rawObj.title || rawObj.bio || rawObj.eitaaChannelUrl)) {
      const safety = evaluateContentSafety(
        `${rawObj.title || ''} ${rawObj.bio || ''} ${rawObj.eitaaChannelUrl || ''}`
      );
      if (!safety.allowed) {
        await logModerationEvent({
          userId: auth.user.id,
          source: 'creator_update',
          action: 'blocked',
          reasonCode: safety.reasonCode || 'FORBIDDEN_CREATOR_CONTENT',
          severity: safety.severity || 'high',
          matchedCategory: safety.category || 'forbidden_commercial',
          excerpt: `${rawObj.title || ''} — ${rawObj.bio || ''}`,
          ipAddress: getClientIp(request),
          meta: { matchedRule: safety.matchedRule },
        });
      }
    }
    return NextResponse.json(
      {
        code: 'VALIDATION_ERROR',
        error: parsed.error.issues[0]?.message || 'اطلاعات نامعتبر است.',
      },
      { status: 400 }
    );
  }

  try {
    const existingRes = await query<{ id: string; owner_user_id: string }>(
      isUuid
        ? `SELECT id, owner_user_id FROM creators WHERE id = $1 LIMIT 1`
        : `SELECT id, owner_user_id FROM creators WHERE slug = $1 LIMIT 1`,
      [slugOrId]
    );

    if (existingRes.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'سازنده یافت نشد.' },
        { status: 404 }
      );
    }

    const existing = existingRes.rows[0];
    if (existing.owner_user_id !== auth.user.id) {
      return NextResponse.json(
        { code: 'FORBIDDEN', error: 'دسترسی غیرمجاز.' },
        { status: 403 }
      );
    }

    const { title, bio, category, eitaaChannelUrl } = parsed.data;
    const updateRes = await query(
      `UPDATE creators
       SET title = COALESCE($1, title),
           bio = COALESCE($2, bio),
           category = COALESCE($3, category),
           eitaa_channel_url = COALESCE($4, eitaa_channel_url)
       WHERE id = $5
       RETURNING id, owner_user_id, slug, title, bio, category, eitaa_channel_url, avatar_url, created_at`,
      [title ?? null, bio ?? null, category ?? null, eitaaChannelUrl ?? null, existing.id]
    );

    return NextResponse.json({ creator: updateRes.rows[0] });
  } catch (err) {
    console.error('[api/creators/slugOrId] PATCH error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در بروزرسانی پروفایل.' },
      { status: 500 }
    );
  }
}
