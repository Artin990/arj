'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowLeft,
  Lock,
  Heart,
  Download,
  ShieldCheck,
  Share2,
  Paperclip,
  Flag,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import { WatermarkLayer } from '@/components/WatermarkLayer';
import { EmptyState } from '@/components/EmptyState';
import {
  safeDisableWindowSecure,
  safeDownloadFile,
  safeEnableWindowSecure,
  safeHaptic,
  safeHideMainButton,
  safeOpenEitaaLink,
  safeSetBackButton,
  safeShowAlert,
  safeShowConfirm,
} from '@/lib/eitaa';
import {
  buildChannelPostLink,
  buildShareUrl,
  formatPersianDate,
  formatToman,
  toPersianDigits,
} from '@/lib/format';
import {
  getPostCategoryLabel,
  getPostPreviewImage,
} from '@/lib/validators';

interface PostDetail {
  id: string;
  creator_id: string;
  creator_slug: string;
  creator_title: string;
  creator_channel_url: string;
  access_type: 'free' | 'tier' | 'single';
  content_category: string;
  cover_image_url: string | null;
  min_tier_id: string | null;
  min_tier_title: string | null;
  min_tier_price_toman: number | null;
  single_price_toman: number | null;
  title: string;
  teaser_md: string;
  body_md?: string;
  media_images?: string[];
  video_url?: string | null;
  attachment_url?: string | null;
  attachment_name?: string | null;
  is_screen_protected: boolean;
  likes_count: number;
  liked_by_me?: boolean;
  created_at: string;
  has_attachment: boolean;
  has_video?: boolean;
  media_count?: number;
}

interface PostApiPayload {
  unlocked: boolean;
  post: PostDetail;
}

export default function PostReaderPage() {
  const params = useParams<{ postId: string }>();
  const router = useRouter();
  const { authStatus, apiFetch, getCached, user } = useAppContext();

  const cacheKey = params?.postId
    ? `/api/posts/${encodeURIComponent(params.postId)}`
    : '';
  const initialCached = cacheKey ? getCached<PostApiPayload>(cacheKey) : null;
  const [data, setData] = useState<PostApiPayload | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);
  const [liking, setLiking] = useState(false);
  const [liked, setLiked] = useState(Boolean(initialCached?.post.liked_by_me));
  const [reporting, setReporting] = useState(false);

  const loadPost = useCallback(async () => {
    if (!cacheKey) return;
    if (!getCached(cacheKey)) {
      setLoading(true);
    }
    setError(null);
    const res = await apiFetch<PostApiPayload>(cacheKey);
    if (res.ok && res.data) {
      setData(res.data);
      setLiked(Boolean(res.data.post.liked_by_me));
    } else if (!getCached(cacheKey)) {
      setError(res.error || 'مطلب یافت نشد.');
    }
    setLoading(false);
  }, [apiFetch, cacheKey, getCached]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadPost();
    }
  }, [authStatus, loadPost]);

  useEffect(() => {
    safeHideMainButton();
    const backTarget = data?.post.creator_slug
      ? `/c/${data.post.creator_slug}`
      : '/';
    const cleanup = safeSetBackButton(true, () => {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        router.back();
      } else {
        router.push(backTarget);
      }
    });
    return cleanup;
  }, [data?.post.creator_slug, router]);

  // Feature-Detected enableWindowSecure / disableWindowSecure
  useEffect(() => {
    if (data?.unlocked && data.post.is_screen_protected) {
      safeEnableWindowSecure();
      return () => {
        safeDisableWindowSecure();
      };
    }
    return undefined;
  }, [data?.unlocked, data?.post.is_screen_protected]);

  const handleLike = async () => {
    if (!data || liking) return;
    const prevLiked = liked;
    const prevCount = data.post.likes_count;
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    setLiking(true);
    setLiked(optimisticLiked);
    setData((prev) =>
      prev
        ? {
            ...prev,
            post: {
              ...prev.post,
              likes_count: optimisticCount,
              liked_by_me: optimisticLiked,
            },
          }
        : prev
    );
    safeHaptic(optimisticLiked ? 'light' : 'selection');

    const res = await apiFetch<{ liked: boolean; likes_count: number }>(
      `/api/posts/${encodeURIComponent(data.post.id)}/like`,
      { method: 'POST' }
    );
    if (res.ok && res.data) {
      setLiked(res.data.liked);
      setData((prev) =>
        prev
          ? {
              ...prev,
              post: {
                ...prev.post,
                likes_count: res.data!.likes_count,
                liked_by_me: res.data!.liked,
              },
            }
          : prev
      );
    } else {
      setLiked(prevLiked);
      setData((prev) =>
        prev
          ? {
              ...prev,
              post: {
                ...prev.post,
                likes_count: prevCount,
                liked_by_me: prevLiked,
              },
            }
          : prev
      );
    }
    setLiking(false);
  };

  const handleShare = () => {
    if (!data) return;
    safeHaptic('light');
    const link = buildChannelPostLink(data.post.id, 'باز کردن محتوای ویژه');
    const shareUrl = buildShareUrl(link, data.post.title);
    safeOpenEitaaLink(shareUrl);
  };

  const handleDownloadAttachment = () => {
    if (!data?.post.attachment_url) return;
    safeHaptic('light');
    const fullUrl = data.post.attachment_url.startsWith('http')
      ? data.post.attachment_url
      : `${window.location.origin}${data.post.attachment_url}`;
    safeDownloadFile(fullUrl, data.post.attachment_name || 'attachment.pdf');
  };

  const handleReportPost = async () => {
    if (!data || reporting) return;
    const confirmed = await safeShowConfirm(
      'آیا این مطلب ناقض قوانین محتوایی یا حق نشر است و می‌خواهید آن را برای بررسی مدیریت گزارش دهید؟'
    );
    if (!confirmed) return;

    setReporting(true);
    const res = await apiFetch<{ ok: boolean }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'post',
        targetId: data.post.id,
        reason: 'forbidden_content',
        details: `گزارش از صفحه مطلب: ${data.post.title}`,
      }),
    });
    setReporting(false);

    if (res.ok) {
      safeHaptic('success');
      void safeShowAlert('گزارش تخلف ثبت شد و توسط تیم نظارت بررسی می‌شود.');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در ثبت گزارش.');
    }
  };

  if (loading || authStatus === 'loading') {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 pb-10 arj-safe-top">
        <div className="arj-card h-12 animate-pulse" />
        <div className="arj-card h-56 animate-pulse" />
        <div className="arj-card h-44 animate-pulse" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-lg px-4 pb-10 arj-safe-top">
        <EmptyState
          icon={<Lock aria-hidden="true" className="h-6 w-6 text-[#6b7690]" />}
          title={error || 'مطلب یافت نشد'}
          actionLabel="بازگشت"
          onAction={() => router.push('/')}
        />
      </main>
    );
  }

  const { post, unlocked } = data;
  const previewSrc = getPostPreviewImage(
    post.cover_image_url,
    post.content_category
  );
  const isLockedPaid = !unlocked && post.access_type !== 'free';

  const checkoutHref =
    post.access_type === 'single'
      ? `/checkout?creatorId=${post.creator_id}&targetType=post&targetId=${post.id}`
      : post.min_tier_id
      ? `/checkout?creatorId=${post.creator_id}&targetType=tier&targetId=${post.min_tier_id}`
      : `/c/${post.creator_slug}`;

  return (
    <main className="relative mx-auto max-w-lg space-y-4 px-4 pb-12 arj-safe-top">
      {unlocked && post.is_screen_protected && user && (
        <WatermarkLayer eitaaUserId={user.eitaa_user_id} />
      )}

      {/* Reader Top Bar (Creator pill back + Share iconbtn) */}
      <div className="relative z-20 flex items-center gap-2">
        <Link
          href={`/c/${post.creator_slug}`}
          className="inline-flex h-[44px] items-center gap-2 rounded-[14px] bg-[#f4f6fa] pr-3 pl-2 text-[13.5px] font-extrabold text-[#0f2449] transition-colors hover:bg-[#eef1f7]"
        >
          <ArrowRight aria-hidden="true" className="h-[18px] w-[18px]" />
          <span className="flex h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-[#f9c34f] text-xs font-black text-[#0f2449]">
            {post.creator_title.slice(0, 1)}
          </span>
          <span className="max-w-[175px] truncate">{post.creator_title}</span>
        </Link>

        <span className="flex-1" />

        <button
          type="button"
          aria-label="گزارش تخلف"
          disabled={reporting}
          onClick={() => void handleReportPost()}
          className="arj-iconbtn"
        >
          <Flag aria-hidden="true" className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          aria-label="اشتراک‌گذاری"
          onClick={handleShare}
          className="arj-iconbtn"
        >
          <Share2 aria-hidden="true" className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Main Article Content */}
      <article
        className={`relative z-20 space-y-3.5 ${
          unlocked && post.is_screen_protected ? 'arj-protected-content' : ''
        }`}
      >
        {/* Preview Image or Unlocked Video */}
        {unlocked && post.video_url ? (
          <div className="overflow-hidden rounded-[24px] bg-black shadow-sm">
            <video
              src={post.video_url}
              controls
              controlsList="nodownload"
              playsInline
              poster={previewSrc}
              className="max-h-80 w-full"
            />
          </div>
        ) : (
          <div className="relative h-[220px] w-full overflow-hidden rounded-[24px] bg-[#f4f6fa]">
            <img
              src={previewSrc}
              alt={post.title}
              width={640}
              height={220}
              className={`h-full w-full object-cover ${
                isLockedPaid ? 'scale-110 blur-md brightness-90' : ''
              }`}
            />
            {isLockedPaid && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0f2449]/25">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f9c34f] px-4 py-1.5 text-xs font-extrabold text-[#0f2449]">
                  <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>
                    {post.access_type === 'single' &&
                    post.single_price_toman != null
                      ? formatToman(post.single_price_toman)
                      : 'محتوای ویژه'}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Metadata row */}
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6b7690]">
          <span className="rounded-full bg-[#eef1f7] px-2.5 py-1 text-[11.5px] font-extrabold text-[#0f2449]">
            {getPostCategoryLabel(post.content_category)}
          </span>
          <span>{formatPersianDate(post.created_at)}</span>
          <span className="flex-1" />
          {unlocked && post.is_screen_protected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e3f6ee] px-2.5 py-1 text-[11.5px] font-extrabold text-[#1e9e6a]">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              محتوای محافظت‌شده
            </span>
          )}
        </div>

        {/* Title & Teaser */}
        <h1 className="text-[21px] font-black leading-[1.5] text-[#0f2449]">
          {post.title}
        </h1>
        <p className="text-[14px] leading-[1.95] text-[#6b7690]">
          {post.teaser_md}
        </p>

        {unlocked ? (
          <div className="space-y-4 border-t border-[#e5e9f1] pt-4">
            <div className="whitespace-pre-line text-[15px] leading-[2.05] text-[#0f2449]">
              {post.body_md}
            </div>

            {post.media_images && post.media_images.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {post.media_images.map((imgUrl, idx) => (
                  <img
                    key={`${imgUrl}-${idx}`}
                    src={imgUrl}
                    alt={`${post.title} - ${idx + 1}`}
                    width={300}
                    height={160}
                    loading="lazy"
                    className="h-36 w-full rounded-[16px] border border-[#e5e9f1] object-cover"
                  />
                ))}
              </div>
            )}

            {post.attachment_url && (
              <div className="flex items-center gap-3 rounded-[18px] p-3 shadow-[inset_0_0_0_1.5px_#e5e9f1]">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#fff4d9] text-[#0f2449]">
                  <Paperclip aria-hidden="true" className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-extrabold text-[#0f2449]">
                    پیوست تکمیلی
                  </div>
                  <div className="truncate text-[12px] text-[#6b7690]">
                    {post.attachment_name || 'فایل پیوست'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadAttachment}
                  className="arj-btn-primary inline-flex shrink-0 items-center gap-1.5 px-3.5 text-xs"
                >
                  <Download aria-hidden="true" className="h-4 w-4" />
                  <span>دریافت</span>
                </button>
              </div>
            )}

            {/* Toggle Like */}
            <div className="flex items-center justify-between border-t border-[#e5e9f1] pt-4">
              <button
                type="button"
                aria-pressed={liked}
                onClick={handleLike}
                disabled={liking}
                className={`arj-touch inline-flex items-center gap-2 rounded-[14px] px-4 text-sm font-extrabold transition-all duration-150 active:scale-95 ${
                  liked
                    ? 'bg-[#fdecec] text-[#d64545]'
                    : 'bg-[#f4f6fa] text-[#0f2449] hover:bg-[#eef1f7]'
                }`}
              >
                <Heart
                  aria-hidden="true"
                  className={`h-4 w-4 transition-transform ${
                    liked ? 'scale-110 fill-[#d64545] text-[#d64545]' : ''
                  }`}
                />
                <span className="tabular-nums">
                  {toPersianDigits(post.likes_count)}
                </span>
              </button>
            </div>
          </div>
        ) : (
          /* Navy Unlock Box (ReaderLocked design) */
          <div className="relative mt-4 overflow-hidden rounded-[24px] bg-[#0f2449] px-[18px] py-[22px] text-center text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(70% 60% at 50% 0%, rgba(249,195,79,0.22), transparent 70%)',
              }}
            />
            <div className="relative space-y-3">
              <div className="mx-auto flex h-[58px] w-[58px] items-center justify-center rounded-[20px] bg-[#f9c34f] text-[#0f2449]">
                <Lock aria-hidden="true" className="h-7 w-7" />
              </div>

              <div>
                <h2 className="text-[18px] font-black">محتوای ویژه حامیان</h2>
                {post.access_type === 'single' &&
                post.single_price_toman != null ? (
                  <p className="tabular-nums mt-1 text-[13px] text-[#b9c5dd]">
                    تک‌فروشی ·{' '}
                    <b className="text-white">
                      {formatToman(post.single_price_toman)}
                    </b>
                  </p>
                ) : post.min_tier_title ? (
                  <p className="mt-1 text-[13px] text-[#b9c5dd]">
                    نیازمند عضویت{' '}
                    <b className="text-white">«{post.min_tier_title}»</b>
                  </p>
                ) : null}
              </div>

              <Link
                href={checkoutHref}
                className="arj-btn-gold mt-2 flex w-full items-center justify-center gap-2 text-[14px]"
              >
                <span>
                  {post.access_type === 'single' ? 'خرید مطلب' : 'عضویت'}
                </span>
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
      </article>
    </main>
  );
}
