import { NextRequest, NextResponse } from 'next/server';
import { withTransaction, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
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
    const result = await withTransaction(async (client) => {
      const postCheck = await client.query<{ id: string }>(
        `SELECT id FROM posts WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (postCheck.rowCount === 0) {
        return null;
      }

      const delRes = await client.query(
        `DELETE FROM post_likes WHERE user_id = $1 AND post_id = $2`,
        [auth.user.id, id]
      );

      if ((delRes.rowCount ?? 0) > 0) {
        const decRes = await client.query<{ likes_count: number }>(
          `UPDATE posts
           SET likes_count = GREATEST(0, likes_count - 1)
           WHERE id = $1
           RETURNING likes_count`,
          [id]
        );
        return {
          liked: false,
          likes_count: Number(decRes.rows[0].likes_count),
        };
      }

      await client.query(
        `INSERT INTO post_likes (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [auth.user.id, id]
      );
      const incRes = await client.query<{ likes_count: number }>(
        `UPDATE posts
         SET likes_count = likes_count + 1
         WHERE id = $1
         RETURNING likes_count`,
        [id]
      );
      return {
        liked: true,
        likes_count: Number(incRes.rows[0].likes_count),
      };
    });

    if (!result) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'مطلب یافت نشد.' },
        { status: 404 }
      );
    }

    void logAnalyticsEvent(auth.user.id, result.liked ? 'post_like' : 'post_unlike', {
      postId: id,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('[api/posts/id/like] POST error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در ثبت پسند.' },
      { status: 500 }
    );
  }
}
