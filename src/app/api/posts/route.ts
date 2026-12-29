import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { user } = auth;
  const category = request.nextUrl.searchParams.get('category') || 'all';
  const access = request.nextUrl.searchParams.get('access') || 'all';
  const q = (request.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

  try {
    const [postsRes, subsRes, unlocksRes] = await Promise.all([
      // FAIL-CLOSED: strictly omit body_md, attachment_url, media_images, video_url
      query(
        `SELECT p.id, p.creator_id, p.title, p.teaser_md, p.access_type, p.content_category,
                p.cover_image_url, p.single_price_toman::bigint AS single_price_toman,
                p.likes_count, p.created_at,
                (p.video_url IS NOT NULL) AS has_video,
                (p.attachment_url IS NOT NULL) AS has_attachment,
                c.slug AS creator_slug, c.title AS creator_title, c.owner_user_id,
                mt.price_toman::bigint AS min_tier_price_toman
         FROM posts p
         JOIN creators c ON c.id = p.creator_id
         LEFT JOIN tiers mt ON mt.id = p.min_tier_id
         WHERE p.moderation_status = 'approved' OR c.owner_user_id = $1
         ORDER BY p.created_at DESC
         LIMIT 100`,
        [user.id]
      ),
      query<{ creator_id: string; max_price: string }>(
        `SELECT s.creator_id, MAX(t.price_toman)::bigint AS max_price
         FROM subscriptions s
         JOIN tiers t ON t.id = s.tier_id
         WHERE s.user_id = $1 AND s.status = 'active' AND s.expires_at > now()
         GROUP BY s.creator_id`,
        [user.id]
      ),
      query<{ post_id: string }>(
        `SELECT post_id FROM post_unlocks WHERE user_id = $1`,
        [user.id]
      ),
    ]);

    const subPriceByCreator = new Map(
      subsRes.rows.map((r) => [r.creator_id, Number(r.max_price)])
    );
    const unlockedIds = new Set(unlocksRes.rows.map((r) => r.post_id));

    const posts = postsRes.rows
      .map((row) => {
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
          id: row.id as string,
          creator_id: row.creator_id as string,
          creator_slug: row.creator_slug as string,
          creator_title: row.creator_title as string,
          title: row.title as string,
          teaser_md: row.teaser_md as string,
          access_type: row.access_type as 'free' | 'tier' | 'single',
          content_category: (row.content_category as string) || 'article',
          cover_image_url: (row.cover_image_url as string | null) || null,
          single_price_toman:
            row.single_price_toman != null ? Number(row.single_price_toman) : null,
          likes_count: Number(row.likes_count),
          created_at: row.created_at as string,
          has_video: Boolean(row.has_video),
          has_attachment: Boolean(row.has_attachment),
          unlocked,
        };
      })
      .filter((p) => {
        if (category !== 'all' && p.content_category !== category) return false;
        if (access === 'free' && p.access_type !== 'free') return false;
        if (access === 'paid' && p.access_type === 'free') return false;
        if (
          q &&
          !p.title.toLowerCase().includes(q) &&
          !p.teaser_md.toLowerCase().includes(q) &&
          !p.creator_title.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

    return NextResponse.json({ posts });
  } catch (err) {
    console.error('[api/posts] GET error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در دریافت فهرست مطالب.' },
      { status: 500 }
    );
  }
}
