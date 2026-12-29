import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { user } = auth;

  try {
    const [creatorsRes, subsRes, myCreatorRes, featuredPostsRes, unlocksRes] =
      await Promise.all([
        query(
          `SELECT c.id, c.slug, c.title, c.bio, c.category, c.eitaa_channel_url, c.avatar_url, c.created_at,
                  (SELECT COUNT(*)::int FROM posts p WHERE p.creator_id = c.id) AS posts_count,
                  (SELECT MIN(t.price_toman)::bigint FROM tiers t WHERE t.creator_id = c.id AND t.is_active = true) AS min_price_toman
           FROM creators c
           ORDER BY c.created_at ASC`
        ),
        query(
          `SELECT s.id, s.creator_id, s.tier_id, s.starts_at, s.expires_at, s.status,
                  c.slug AS creator_slug, c.title AS creator_title, c.category AS creator_category,
                  t.title AS tier_title, t.price_toman::bigint AS tier_price_toman
           FROM subscriptions s
           JOIN creators c ON c.id = s.creator_id
           JOIN tiers t ON t.id = s.tier_id
           WHERE s.user_id = $1 AND s.status = 'active' AND s.expires_at > now()
           ORDER BY s.expires_at DESC`,
          [user.id]
        ),
        query(
          `SELECT id, slug, title, bio, category, eitaa_channel_url, avatar_url, verification_status, created_at
           FROM creators
           WHERE owner_user_id = $1
           LIMIT 1`,
          [user.id]
        ),
        // FAIL-CLOSED: omit body_md, attachment_url, media_images, video_url
        query(
          `SELECT p.id, p.creator_id, p.title, p.teaser_md, p.access_type, p.content_category,
                  p.cover_image_url, p.single_price_toman::bigint AS single_price_toman,
                  p.likes_count, p.created_at,
                  (p.video_url IS NOT NULL) AS has_video,
                  c.slug AS creator_slug, c.title AS creator_title, c.owner_user_id,
                  mt.price_toman::bigint AS min_tier_price_toman
           FROM posts p
           JOIN creators c ON c.id = p.creator_id
           LEFT JOIN tiers mt ON mt.id = p.min_tier_id
           WHERE p.moderation_status = 'approved' OR c.owner_user_id = $1
           ORDER BY p.created_at DESC
           LIMIT 12`,
          [user.id]
        ),
        query<{ post_id: string }>(
          `SELECT post_id FROM post_unlocks WHERE user_id = $1`,
          [user.id]
        ),
      ]);

    const subPriceByCreator = new Map<string, number>();
    for (const row of subsRes.rows) {
      const price = Number(row.tier_price_toman);
      const prev = subPriceByCreator.get(row.creator_id) ?? -1;
      if (price > prev) subPriceByCreator.set(row.creator_id, price);
    }
    const unlockedIds = new Set(unlocksRes.rows.map((r) => r.post_id));

    return NextResponse.json({
      creators: creatorsRes.rows.map((row) => ({
        ...row,
        min_price_toman: row.min_price_toman != null ? Number(row.min_price_toman) : null,
      })),
      mySubscriptions: subsRes.rows.map((row) => ({
        ...row,
        tier_price_toman: Number(row.tier_price_toman),
      })),
      myCreator: myCreatorRes.rows[0] ?? null,
      featuredPosts: featuredPostsRes.rows.map((row) => {
        const isOwner = row.owner_user_id === user.id;
        let unlocked = isOwner || row.access_type === 'free';
        if (!unlocked && row.access_type === 'tier') {
          const userMax = subPriceByCreator.get(row.creator_id);
          const minReq =
            row.min_tier_price_toman != null
              ? Number(row.min_tier_price_toman)
              : 0;
          if (userMax !== undefined && userMax >= minReq) {
            unlocked = true;
          }
        }
        if (!unlocked && row.access_type === 'single' && unlockedIds.has(row.id)) {
          unlocked = true;
        }

        return {
          id: row.id,
          title: row.title,
          teaser_md: row.teaser_md,
          access_type: row.access_type,
          content_category: row.content_category,
          cover_image_url: row.cover_image_url,
          single_price_toman:
            row.single_price_toman != null ? Number(row.single_price_toman) : null,
          likes_count: Number(row.likes_count),
          created_at: row.created_at,
          has_video: Boolean(row.has_video),
          creator_slug: row.creator_slug,
          creator_title: row.creator_title,
          unlocked,
        };
      }),
    });
  } catch (err) {
    console.error('[api/explore] error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در دریافت اطلاعات.' },
      { status: 500 }
    );
  }
}
