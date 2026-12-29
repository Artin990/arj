import { NextRequest, NextResponse } from 'next/server';
import { query, logAnalyticsEvent } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import {
  createPostSchema,
  validateAttachmentUrl,
  validateCoverImageUrl,
  validateVideoUrl,
} from '@/lib/validators';
import { evaluateContentSafety } from '@/lib/moderation';
import {
  checkModerationCooldown,
  checkPostPublishRateLimit,
  logModerationEvent,
} from '@/lib/moderation-server';
import { getClientIp } from '@/lib/admin-auth';
import { buildChannelPostLink } from '@/lib/format';
import { notifySupportersOfNewPost } from '@/lib/eitaa-api';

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

  const parsed = createPostSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: 'VALIDATION_ERROR',
        error: parsed.error.issues[0]?.message || 'اطلاعات مطلب نامعتبر است.',
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const ip = getClientIp(request);

  // Cooldown guard for repeated policy violators
  const cooldown = await checkModerationCooldown(auth.user.id);
  if (!cooldown.allowed) {
    return NextResponse.json(
      {
        code: 'MODERATION_COOLDOWN',
        error:
          'به دلیل تلاش‌های مکرر برای انتشار محتوای غیرمجاز، امکان انتشار موقتاً تا ۱ ساعت محدود شده است.',
      },
      { status: 429 }
    );
  }

  // Deep content safety check (obscene/adult, illegal, gambling, forbidden categories, XSS/malicious links, spam)
  const combinedText = [
    data.title,
    data.teaserMd,
    data.bodyMd,
    data.attachmentName || '',
    data.coverImageUrl || '',
    data.videoUrl || '',
    data.attachmentUrl || '',
    ...(data.mediaImages || []),
  ].join('\n');
  const safety = evaluateContentSafety(combinedText);
  if (!safety.allowed) {
    await logModerationEvent({
      userId: auth.user.id,
      source: 'post_create',
      action: 'blocked',
      reasonCode: safety.reasonCode || 'CONTENT_POLICY_VIOLATION',
      severity: safety.severity || 'high',
      matchedCategory: safety.category || 'forbidden_commercial',
      excerpt: `${data.title} — ${data.teaserMd}`,
      ipAddress: ip,
      meta: { slugOrId, matchedRule: safety.matchedRule },
    });
    return NextResponse.json(
      {
        code: safety.reasonCode || 'FORBIDDEN_CONTENT',
        error:
          safety.message ||
          'محتوای واردشده مغایر با قوانین امنیتی و اخلاقی ارج است و امکان انتشار ندارد.',
      },
      { status: 400 }
    );
  }

  if (data.coverImageUrl) {
    const coverCheck = validateCoverImageUrl(data.coverImageUrl);
    if (!coverCheck.ok) {
      return NextResponse.json(
        { code: 'INVALID_COVER_IMAGE', error: coverCheck.error },
        { status: 400 }
      );
    }
  }

  for (const imgUrl of data.mediaImages || []) {
    const imgCheck = validateCoverImageUrl(imgUrl);
    if (!imgCheck.ok) {
      return NextResponse.json(
        { code: 'INVALID_MEDIA_IMAGE', error: imgCheck.error },
        { status: 400 }
      );
    }
  }

  if (data.videoUrl) {
    const videoCheck = validateVideoUrl(data.videoUrl);
    if (!videoCheck.ok) {
      return NextResponse.json(
        { code: 'INVALID_VIDEO', error: videoCheck.error },
        { status: 400 }
      );
    }
  }

  if (data.attachmentUrl) {
    const check = validateAttachmentUrl(data.attachmentUrl);
    if (!check.ok) {
      return NextResponse.json(
        { code: 'INVALID_ATTACHMENT', error: check.error },
        { status: 400 }
      );
    }
  }

  if (data.accessType === 'single' && !data.singlePriceToman) {
    return NextResponse.json(
      { code: 'PRICE_REQUIRED', error: 'قیمت تک‌فروشی را وارد کنید.' },
      { status: 400 }
    );
  }

  try {
    const creatorRes = await query<{
      id: string;
      owner_user_id: string;
      title: string;
      verification_status: 'pending' | 'verified' | 'rejected';
    }>(
      `SELECT id, owner_user_id, title, verification_status FROM creators WHERE id::text = $1 OR slug = $1 LIMIT 1`,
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

    // Clause 14 Seller Verification (KYC): unverified creators may only publish free non-shop content
    if (
      creator.verification_status !== 'verified' &&
      (data.accessType !== 'free' || data.contentCategory === 'shop')
    ) {
      return NextResponse.json(
        {
          code: 'CREATOR_VERIFICATION_REQUIRED',
          error:
            'انتشار مطالب پولی یا فروشگاهی نیازمند تکمیل احراز هویت فروشنده و تأیید مدیریت است. تا زمان تأیید می‌توانید مطالب رایگان منتشر کنید.',
        },
        { status: 403 }
      );
    }

    const publishLimit = await checkPostPublishRateLimit(creator.id);
    if (!publishLimit.allowed) {
      await logModerationEvent({
        userId: auth.user.id,
        creatorId: creator.id,
        source: 'post_create',
        action: 'blocked',
        reasonCode: 'POST_RATE_LIMIT',
        severity: 'medium',
        matchedCategory: 'spam_anomaly',
        excerpt: data.title,
        ipAddress: ip,
        meta: { countLast10m: publishLimit.count },
      });
      return NextResponse.json(
        {
          code: 'RATE_LIMITED',
          error: 'تعداد انتشار مطالب در ۱۰ دقیقه اخیر به سقف مجاز رسیده است.',
        },
        { status: 429 }
      );
    }

    const hasMediaForHumanReview = Boolean(
      data.coverImageUrl ||
        (data.mediaImages && data.mediaImages.length > 0) ||
        data.videoUrl ||
        data.attachmentUrl
    );
    const moderationStatus = hasMediaForHumanReview ? 'pending_review' : 'approved';

    const postRes = await query(
      `INSERT INTO posts
        (creator_id, access_type, content_category, moderation_status, cover_image_url, media_images, video_url, min_tier_id, single_price_toman, title, teaser_md, body_md, attachment_url, attachment_name, is_screen_protected)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING id, creator_id, access_type, content_category, moderation_status, cover_image_url, min_tier_id, single_price_toman::bigint AS single_price_toman,
                 title, teaser_md, is_screen_protected, likes_count, created_at`,
      [
        creator.id,
        data.accessType,
        data.contentCategory,
        moderationStatus,
        data.coverImageUrl || null,
        JSON.stringify(data.mediaImages || []),
        data.videoUrl || null,
        data.accessType === 'tier' ? data.minTierId ?? null : null,
        data.accessType === 'single' ? data.singlePriceToman ?? null : null,
        data.title,
        data.teaserMd,
        data.bodyMd,
        data.attachmentUrl || null,
        data.attachmentName || null,
        data.isScreenProtected,
      ]
    );

    const post = postRes.rows[0];
    const channelLink = buildChannelPostLink(post.id, 'باز کردن محتوای ویژه');

    // Only notify supporters immediately when post is approved (media posts wait for human admin review)
    let notificationStatus: 'sent' | 'partial' | 'quota_exceeded' = 'sent';
    if (moderationStatus === 'approved') {
      const supportersRes = await query<{ eitaa_user_id: string }>(
        `SELECT DISTINCT u.eitaa_user_id::bigint AS eitaa_user_id
         FROM subscriptions s
         JOIN users u ON u.id = s.user_id
         WHERE s.creator_id = $1
           AND s.status = 'active'
           AND s.expires_at > now()
           AND u.notifications_enabled = true
           AND u.allows_write_to_pm = true`,
        [creator.id]
      );

      const supporterIds = supportersRes.rows.map((r) => Number(r.eitaa_user_id));

      notificationStatus = await notifySupportersOfNewPost({
        creatorTitle: creator.title,
        postTitle: data.title,
        channelLink,
        supporterEitaaIds: supporterIds,
      });
    }

    void logAnalyticsEvent(auth.user.id, 'post_published', {
      postId: post.id,
      creatorId: creator.id,
      accessType: data.accessType,
      moderationStatus,
      notificationStatus,
    });

    return NextResponse.json(
      {
        post: {
          ...post,
          single_price_toman:
            post.single_price_toman != null ? Number(post.single_price_toman) : null,
        },
        channelLink,
        moderation_status: moderationStatus,
        notification_status: notificationStatus,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/creators/posts] POST error:', err);
    return NextResponse.json(
      { code: 'DB_ERROR', error: 'خطا در انتشار مطلب.' },
      { status: 500 }
    );
  }
}
