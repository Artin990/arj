import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAdminAuth } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const [
      kpiRes,
      creatorsRes,
      postsRes,
      couponsRes,
      ordersRes,
      auditRes,
      moderationRes,
      loginAttemptsRes,
    ] = await Promise.all([
      query<{
        users_count: string;
        creators_count: string;
        posts_count: string;
        active_subs_count: string;
        paid_orders_count: string;
        total_revenue_toman: string;
        blocked_24h_count: string;
      }>(`
        SELECT
          (SELECT COUNT(*)::text FROM users) AS users_count,
          (SELECT COUNT(*)::text FROM creators) AS creators_count,
          (SELECT COUNT(*)::text FROM posts) AS posts_count,
          (SELECT COUNT(*)::text FROM subscriptions WHERE status = 'active' AND expires_at > now()) AS active_subs_count,
          (SELECT COUNT(*)::text FROM orders WHERE status = 'paid') AS paid_orders_count,
          (SELECT COALESCE(SUM(net_amount_toman), 0)::text FROM orders WHERE status = 'paid') AS total_revenue_toman,
          (SELECT COUNT(*)::text FROM moderation_logs WHERE action = 'blocked' AND created_at > now() - interval '24 hours') AS blocked_24h_count
      `),
      query<{
        id: string;
        slug: string;
        title: string;
        category: string;
        eitaa_channel_url: string;
        created_at: string;
        posts_count: string;
        active_subs_count: string;
      }>(`
        SELECT
          c.id,
          c.slug,
          c.title,
          c.category,
          c.eitaa_channel_url,
          c.created_at,
          (SELECT COUNT(*)::text FROM posts p WHERE p.creator_id = c.id) AS posts_count,
          (SELECT COUNT(*)::text FROM subscriptions s WHERE s.creator_id = c.id AND s.status = 'active' AND s.expires_at > now()) AS active_subs_count
        FROM creators c
        ORDER BY c.created_at DESC
        LIMIT 100
      `),
      query<{
        id: string;
        title: string;
        access_type: string;
        content_category: string;
        single_price_toman: string | null;
        likes_count: number;
        created_at: string;
        creator_title: string;
        creator_slug: string;
      }>(`
        SELECT
          p.id,
          p.title,
          p.access_type,
          p.content_category,
          p.single_price_toman::text,
          p.likes_count,
          p.created_at,
          c.title AS creator_title,
          c.slug AS creator_slug
        FROM posts p
        JOIN creators c ON c.id = p.creator_id
        ORDER BY p.created_at DESC
        LIMIT 150
      `),
      query<{
        id: string;
        code: string;
        discount_percent: number;
        max_uses: number;
        used_count: number;
        expires_at: string | null;
        is_active: boolean;
        creator_title: string | null;
      }>(`
        SELECT
          cp.id,
          cp.code,
          cp.discount_percent,
          cp.max_uses,
          cp.used_count,
          cp.expires_at,
          cp.is_active,
          c.title AS creator_title
        FROM coupons cp
        LEFT JOIN creators c ON c.id = cp.creator_id
        ORDER BY cp.is_active DESC, cp.code ASC
        LIMIT 100
      `),
      query<{
        id: string;
        target_type: string;
        gross_amount_toman: string;
        discount_amount_toman: string;
        net_amount_toman: string;
        coupon_code: string | null;
        status: string;
        created_at: string;
        creator_title: string;
        user_name: string;
      }>(`
        SELECT
          o.id,
          o.target_type,
          o.gross_amount_toman::text,
          o.discount_amount_toman::text,
          o.net_amount_toman::text,
          o.coupon_code,
          o.status,
          o.created_at,
          c.title AS creator_title,
          TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) AS user_name
        FROM orders o
        JOIN creators c ON c.id = o.creator_id
        JOIN users u ON u.id = o.user_id
        ORDER BY o.created_at DESC
        LIMIT 50
      `),
      query<{
        id: string;
        actor: string;
        action: string;
        target_type: string | null;
        target_id: string | null;
        ip_address: string | null;
        meta_json: Record<string, unknown>;
        created_at: string;
      }>(`
        SELECT id::text, actor, action, target_type, target_id, ip_address, meta_json, created_at
        FROM admin_audit_logs
        ORDER BY created_at DESC
        LIMIT 80
      `),
      query<{
        id: string;
        source: string;
        action: string;
        reason_code: string;
        severity: string;
        matched_category: string;
        excerpt: string | null;
        ip_address: string | null;
        created_at: string;
        user_name: string | null;
      }>(`
        SELECT
          m.id::text,
          m.source,
          m.action,
          m.reason_code,
          m.severity,
          m.matched_category,
          m.excerpt,
          m.ip_address,
          m.created_at,
          NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name
        FROM moderation_logs m
        LEFT JOIN users u ON u.id = m.user_id
        ORDER BY m.created_at DESC
        LIMIT 80
      `),
      query<{
        id: string;
        ip_address: string;
        username: string | null;
        succeeded: boolean;
        created_at: string;
      }>(`
        SELECT id::text, ip_address, username, succeeded, created_at
        FROM admin_login_attempts
        ORDER BY created_at DESC
        LIMIT 50
      `),
    ]);

    const k = kpiRes.rows[0];
    return NextResponse.json(
      {
        kpi: {
          users: Number(k?.users_count || 0),
          creators: Number(k?.creators_count || 0),
          posts: Number(k?.posts_count || 0),
          activeSubscriptions: Number(k?.active_subs_count || 0),
          paidOrders: Number(k?.paid_orders_count || 0),
          totalRevenueToman: Number(k?.total_revenue_toman || 0),
          blockedAttempts24h: Number(k?.blocked_24h_count || 0),
        },
        creators: creatorsRes.rows.map((r) => ({
          ...r,
          posts_count: Number(r.posts_count || 0),
          active_subs_count: Number(r.active_subs_count || 0),
        })),
        posts: postsRes.rows.map((r) => ({
          ...r,
          single_price_toman: r.single_price_toman
            ? Number(r.single_price_toman)
            : null,
        })),
        coupons: couponsRes.rows,
        orders: ordersRes.rows.map((r) => ({
          ...r,
          gross_amount_toman: Number(r.gross_amount_toman || 0),
          discount_amount_toman: Number(r.discount_amount_toman || 0),
          net_amount_toman: Number(r.net_amount_toman || 0),
        })),
        auditLogs: auditRes.rows,
        moderationLogs: moderationRes.rows,
        loginAttempts: loginAttemptsRes.rows,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[admin/overview] DB error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در دریافت اطلاعات مدیریت.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
