import { query } from '@/lib/db';
import type { ModerationSeverity } from '@/lib/moderation';

/**
 * Records a moderation block/flag event in PostgreSQL for Super Admin review.
 */
export async function logModerationEvent(params: {
  userId?: string | null;
  creatorId?: string | null;
  source: 'post_create' | 'creator_create' | 'creator_update' | 'tier_upsert' | 'upload';
  action: 'blocked' | 'flagged';
  reasonCode: string;
  severity: ModerationSeverity;
  matchedCategory: string;
  excerpt?: string | null;
  ipAddress?: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const safeExcerpt = params.excerpt
    ? params.excerpt.replace(/\s+/g, ' ').trim().slice(0, 180)
    : null;

  await query(
    `INSERT INTO moderation_logs
      (user_id, creator_id, source, action, reason_code, severity, matched_category, excerpt, ip_address, meta_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
    [
      params.userId ?? null,
      params.creatorId ?? null,
      params.source,
      params.action,
      params.reasonCode,
      params.severity,
      params.matchedCategory,
      safeExcerpt,
      params.ipAddress ?? null,
      JSON.stringify(params.meta ?? {}),
    ]
  ).catch((err) => {
    console.warn('[moderation] failed to write log:', err);
  });
}

/**
 * Checks if a user has triggered too many blocked moderation attempts in the last hour.
 */
export async function checkModerationCooldown(
  userId: string
): Promise<{ allowed: boolean; recentBlocks: number }> {
  try {
    const res = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM moderation_logs
       WHERE user_id = $1
         AND action = 'blocked'
         AND created_at > now() - interval '1 hour'`,
      [userId]
    );
    const recentBlocks = Number(res.rows[0]?.count || 0);
    return { allowed: recentBlocks < 5, recentBlocks };
  } catch {
    return { allowed: true, recentBlocks: 0 };
  }
}

/**
 * Limits post publishing burst rate per creator (max 10 posts / 10 minutes).
 */
export async function checkPostPublishRateLimit(
  creatorId: string
): Promise<{ allowed: boolean; count: number }> {
  try {
    const res = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM posts
       WHERE creator_id = $1
         AND created_at > now() - interval '10 minutes'`,
      [creatorId]
    );
    const count = Number(res.rows[0]?.count || 0);
    return { allowed: count < 10, count };
  } catch {
    return { allowed: true, count: 0 };
  }
}
