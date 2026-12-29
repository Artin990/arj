import { NextRequest, NextResponse } from 'next/server';
import { query, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { signMediaUrl } from '@/lib/media-token';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json(
      { code: 'INVALID_ID', error: 'شناسه مطلب نامعتبر است.' },
      { status: 400 }
    );
  }

  try {
    const postRes = await query(
      `SELECT p.id, p.creator_id, p.access_type, p.content_category, p.moderation_status, p.cover_image_url,
              p.media_images, p.video_url, p.min_tier_id,
              p.single_price_toman::bigint AS single_price_toman,
              p.title, p.teaser_md, p.body_md, p.attachment_url, p.attachment_name,
              p.is_screen_protected, p.likes_count, p.created_at,
              EXISTS(SELECT 1 FROM post_likes pl WHERE pl.user_id = $2 AND pl.post_id = p.id) AS liked_by_me,
              c.slug AS creator_slug, c.title AS creator_title,
              c.owner_user_id AS creator_owner_user_id,
              c.eitaa_channel_url AS creator_channel_url,
              mt.title AS min_tier_title, mt.price_toman::bigint AS min_tier_price_toman
       FROM posts p
       JOIN creators c ON c.id = p.creator_id
       LEFT JOIN tiers mt ON mt.id = p.min_tier_id
       WHERE p.id = $1
       LIMIT 1`,
      [id, auth.user.id]
    );

    if (postRes.rowCount === 0) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'مطلب یافت نشد.' },
        { status: 404 }
      );
    }

    const row = postRes.rows[0];
    const isOwner = row.creator_owner_user_id === auth.user.id;
    if (row.moderation_status && row.moderation_status !== 'approved' && !isOwner) {
      return NextResponse.json(
        {
          code: 'POST_PENDING_MODERATION',
          error: 'این مطلب در صف نظارت انسانی است و هنوز منتشر نشده است.',
        },
        { status: 403 }
      );
    }
    let unlocked = false;

    if (isOwner || row.access_type === 'free') {
      unlocked = true;
    } else if (row.access_type === 'tier') {
      const subRes = await query(
        `SELECT t.price_toman::bigint AS tier_price_toman
         FROM subscriptions s
         JOIN tiers t ON t.id = s.tier_id
         WHERE s.user_id = $1 AND s.creator_id = $2
           AND s.status = 'active' AND s.expires_at > now()
         ORDER BY t.price_toman DESC
         LIMIT 1`,
        [auth.user.id, row.creator_id]
      );
      if ((subRes.rowCount ?? 0) > 0) {
        const userTierPrice = Number(subRes.rows[0].tier_price_toman);
        const minRequiredPrice =
          row.min_tier_price_toman != null ? Number(row.min_tier_price_toman) : 0;
        if (userTierPrice >= minRequiredPrice) {
          unlocked = true;
        }
      }
    } else if (row.access_type === 'single') {
      const unlockRes = await query(
        `SELECT id FROM post_unlocks WHERE user_id = $1 AND post_id = $2 LIMIT 1`,
        [auth.user.id, row.id]
      );
      if ((unlockRes.rowCount ?? 0) > 0) {
        unlocked = true;
      }
    }

    void logAnalyticsEvent(auth.user.id, 'post_view', {
      postId: row.id,
      unlocked,
      accessType: row.access_type,
    });

    // FAIL-CLOSED: strictly construct response without body_md or attachment_url when locked
    const basePost = {
      id: row.id,
      creator_id: row.creator_id,
      creator_slug: row.creator_slug,
      creator_title: row.creator_title,
      creator_channel_url: row.creator_channel_url,
      access_type: row.access_type as 'free' | 'tier' | 'single',
      content_category: (row.content_category as string) || 'article',
      cover_image_url: (row.cover_image_url as string | null) || null,
      min_tier_id: row.min_tier_id as string | null,
      min_tier_title: row.min_tier_title as string | null,
      min_tier_price_toman:
        row.min_tier_price_toman != null ? Number(row.min_tier_price_toman) : null,
      single_price_toman:
        row.single_price_toman != null ? Number(row.single_price_toman) : null,
      title: row.title as string,
      teaser_md: row.teaser_md as string,
      is_screen_protected: Boolean(row.is_screen_protected),
      likes_count: Number(row.likes_count),
      liked_by_me: Boolean(row.liked_by_me),
      created_at: row.created_at as string,
      has_attachment: Boolean(row.attachment_url),
      has_video: Boolean(row.video_url),
      media_count: Array.isArray(row.media_images) ? row.media_images.length : 0,
    };

    if (unlocked) {
      const signedMediaImages = Array.isArray(row.media_images)
        ? (row.media_images as string[])
            .map((u) => signMediaUrl(u, auth.user.id))
            .filter((u): u is string => Boolean(u))
        : [];
      return NextResponse.json({
        unlocked: true,
        post: {
          ...basePost,
          body_md: row.body_md as string,
          media_images: signedMediaImages,
          video_url: signMediaUrl(row.video_url as string | null, auth.user.id),
          attachment_url: signMediaUrl(
            row.attachment_url as string | null,
            auth.user.id
          ),
          attachment_name: row.attachment_name as string | null,
        },
      });
    }

    return NextResponse.json({
      unlocked: false,
      post: basePost,
    });
  } catch (err) {
    console.error('[api/posts/id] GET error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در دریافت مطلب.' },
      { status: 500 }
    );
  }
}
