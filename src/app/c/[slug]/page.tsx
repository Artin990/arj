'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ExternalLink,
  Share2,
  Lock,
  Unlock,
  Heart,
  Paperclip,
  Crown,
  Gift,
  Home,
  Check,
  Star,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import { EmptyState } from '@/components/EmptyState';
import {
  safeHideMainButton,
  safeOpenEitaaLink,
  safeSetBackButton,
  safeHaptic,
} from '@/lib/eitaa';
import {
  buildCreatorLink,
  buildShareUrl,
  formatPersianDate,
  formatToman,
  toPersianDigits,
} from '@/lib/format';
import {
  ALLOWED_CATEGORIES,
  getPostCategoryLabel,
  getPostPreviewImage,
} from '@/lib/validators';

interface CreatorDetail {
  id: string;
  slug: string;
  title: string;
  bio: string | null;
  category: string;
  eitaa_channel_url: string;
}

interface TierItem {
  id: string;
  title: string;
  description: string | null;
  price_toman: number;
  duration_days: number;
}

interface PostSummary {
  id: string;
  access_type: 'free' | 'tier' | 'single';
  content_category: string;
  cover_image_url: string | null;
  single_price_toman: number | null;
  title: string;
  teaser_md: string;
  likes_count: number;
  created_at: string;
  has_attachment: boolean;
  unlocked: boolean;
}

interface CreatorPagePayload {
  creator: CreatorDetail;
  tiers: TierItem[];
  posts: PostSummary[];
  activeSubscription: {
    id: string;
    tier_id: string;
    tier_title: string;
    expires_at: string;
  } | null;
  isOwner: boolean;
}

function getCreatorCategoryLabel(id: string): string {
  return ALLOWED_CATEGORIES.find((c) => c.id === id)?.label || id;
}

export default function CreatorPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { authStatus, apiFetch, getCached } = useAppContext();

  const cacheKey = params?.slug
    ? `/api/creators/${encodeURIComponent(params.slug)}`
    : '';
  const initialCached = cacheKey
    ? getCached<CreatorPagePayload>(cacheKey)
    : null;
  const [data, setData] = useState<CreatorPagePayload | null>(initialCached);
  const [activeSection, setActiveSection] = useState<'posts' | 'tiers'>('posts');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    safeHideMainButton();
    const cleanup = safeSetBackButton(true, () => router.push('/'));
    return cleanup;
  }, [router]);

  const loadCreator = useCallback(async () => {
    if (!cacheKey) return;
    if (!getCached(cacheKey)) {
      setLoading(true);
    }
    setError(null);
    const res = await apiFetch<CreatorPagePayload>(cacheKey);
    if (res.ok && res.data) {
      setData(res.data);
    } else if (!getCached(cacheKey)) {
      setError(res.error || 'صفحه سازنده یافت نشد.');
    }
    setLoading(false);
  }, [apiFetch, cacheKey, getCached]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadCreator();
    }
  }, [authStatus, loadCreator]);

  const handleShare = () => {
    if (!data) return;
    safeHaptic('light');
    const link = buildCreatorLink(data.creator.slug, 'مشاهده در ارج');
    const shareUrl = buildShareUrl(
      link,
      `باشگاه حامیان «${data.creator.title}» در ارج`
    );
    safeOpenEitaaLink(shareUrl);
  };

  const handleOpenChannel = () => {
    if (!data) return;
    safeHaptic('light');
    safeOpenEitaaLink(data.creator.eitaa_channel_url);
  };

  if (loading || authStatus === 'loading') {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 pb-28 arj-safe-top">
        <div className="arj-card h-56 animate-pulse" />
        <div className="arj-card h-12 animate-pulse" />
        <div className="arj-card h-64 animate-pulse" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-lg px-4 pb-28 arj-safe-top">
        <EmptyState
          icon={<Home aria-hidden="true" className="h-6 w-6 text-[#6b7690]" />}
          title={error || 'سازنده یافت نشد'}
          actionLabel="بازگشت"
          onAction={() => router.push('/')}
        />
      </main>
    );
  }

  const { creator, tiers, posts, activeSubscription } = data;
  const availableCats = Array.from(new Set(posts.map((p) => p.content_category)));
  const filteredPosts =
    selectedCategory === 'all'
      ? posts
      : posts.filter((p) => p.content_category === selectedCategory);

  return (
    <main className="mx-auto max-w-lg pb-28">
      {/* Top Navy Header Banner (CreatorHeader design) */}
      <div className="relative h-[144px] overflow-hidden bg-[#0f2449] arj-safe-top">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-4 h-56 w-56 rounded-full bg-[#f9c34f]/12"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 left-14 h-36 w-36 rounded-full bg-[#f9c34f]/12"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full border-[18px] border-white/8"
        />

        <div className="relative z-10 flex items-center justify-between px-4 pt-1">
          <button
            type="button"
            onClick={() => router.push('/')}
            aria-label="بازگشت به خانه"
            className="arj-iconbtn bg-white/14 text-white hover:bg-white/20"
          >
            <Home aria-hidden="true" className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label="اشتراک‌گذاری"
            className="arj-iconbtn bg-white/14 text-white hover:bg-white/20"
          >
            <Share2 aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Overlapping White Profile Card */}
      <section className="arj-enter relative mx-4 -mt-11 rounded-[24px] bg-white px-[18px] pb-[18px] shadow-[0_12px_30px_rgba(15,36,73,0.1)]">
        <div className="-translate-y-7 -mb-5 flex items-end gap-2.5">
          <div className="rounded-[28px] bg-white p-1">
            <div className="flex h-[76px] w-[76px] items-center justify-center rounded-[24px] bg-[#f9c34f] text-[34px] font-black text-[#0f2449]">
              {creator.title.slice(0, 1)}
            </div>
          </div>
          <span className="mb-2 rounded-full bg-[#fff4d9] px-2.5 py-1 text-[11.5px] font-extrabold text-[#8a5a00]">
            {getCreatorCategoryLabel(creator.category)}
          </span>
        </div>

        <h1 className="text-[21px] font-black text-[#0f2449]">{creator.title}</h1>
        {creator.bio && (
          <p className="mt-1 text-[13px] leading-[1.8] text-[#6b7690]">
            {creator.bio}
          </p>
        )}

        {activeSubscription && (
          <div className="mt-3 flex items-center gap-2 rounded-[14px] bg-[#fff4d9] px-3 py-2.5 text-[13px]">
            <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-[#f9c34f] text-[#0f2449]">
              <Crown aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
            <b className="font-extrabold text-[#0f2449]">
              {activeSubscription.tier_title}
            </b>
            <span className="flex-1" />
            <span className="text-xs font-bold text-[#8a5a00]">
              تا {formatPersianDate(activeSubscription.expires_at)}
            </span>
          </div>
        )}

        {/* Stats Strip */}
        <div className="my-3.5 flex rounded-[16px] bg-[#f4f6fa]">
          <div className="flex-1 py-2.5 text-center">
            <div className="tabular-nums text-[18px] font-black text-[#0f2449]">
              {toPersianDigits(posts.length)}
            </div>
            <div className="text-[11.5px] text-[#6b7690]">تعداد مطالب</div>
          </div>
          <div className="flex-1 border-r border-[#e5e9f1] py-2.5 text-center">
            <div className="tabular-nums text-[18px] font-black text-[#0f2449]">
              {toPersianDigits(tiers.length)}
            </div>
            <div className="text-[11.5px] text-[#6b7690]">سطوح عضویت</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleOpenChannel}
            className="arj-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 text-[13.5px]"
          >
            <ExternalLink aria-hidden="true" className="h-4 w-4" />
            <span>کانال سازنده</span>
          </button>
          <Link
            href={`/checkout?creatorId=${creator.id}&targetType=tip`}
            className="arj-btn-gold inline-flex flex-1 items-center justify-center gap-1.5 text-[13.5px]"
          >
            <Gift aria-hidden="true" className="h-4 w-4" />
            <span>حمایت اختیاری</span>
          </Link>
        </div>
      </section>

      {/* Segmented Switcher */}
      <div className="px-4 pt-4 pb-3">
        <div role="tablist" className="arj-seg">
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'posts'}
            onClick={() => {
              safeHaptic('selection');
              setActiveSection('posts');
            }}
            className={`arj-seg-it ${
              activeSection === 'posts' ? 'arj-seg-it-active' : ''
            }`}
          >
            مطالب ({toPersianDigits(posts.length)})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'tiers'}
            onClick={() => {
              safeHaptic('selection');
              setActiveSection('tiers');
            }}
            className={`arj-seg-it ${
              activeSection === 'tiers' ? 'arj-seg-it-active' : ''
            }`}
          >
            سطوح عضویت
          </button>
        </div>
      </div>

      {/* Tiers Section */}
      {activeSection === 'tiers' ? (
        <section className="space-y-3.5 px-4 pt-1">
          {tiers.length === 0 ? (
            <EmptyState
              icon={<Crown aria-hidden="true" className="h-5 w-5 text-[#f2ae2e]" />}
              title="سطح عضویتی ثبت نشده است"
            />
          ) : (
            tiers.map((tier, idx) => {
              const isCurrent = activeSubscription?.tier_id === tier.id;
              const isFeatured = idx === tiers.length - 1 && tiers.length > 1;

              return (
                <div
                  key={tier.id}
                  style={{ animationDelay: `${idx * 35}ms` }}
                  className={`arj-enter relative rounded-[22px] p-4 ${
                    isFeatured
                      ? 'bg-[#0f2449] text-white shadow-[0_14px_30px_rgba(15,36,73,0.2)]'
                      : 'bg-white text-[#0f2449] shadow-[inset_0_0_0_1.5px_#e5e9f1]'
                  }`}
                >
                  {isFeatured && (
                    <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-[#f9c34f] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0f2449]">
                      <Star aria-hidden="true" className="h-3 w-3 fill-current" />
                      پیشنهادی
                    </span>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="flex-1">
                      <h2 className="text-[16px] font-black">{tier.title}</h2>
                      {tier.description && (
                        <p className="mt-1 text-[12.5px] opacity-70">
                          {tier.description}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-left">
                      <div className="tabular-nums text-[18px] font-black">
                        {formatToman(tier.price_toman).replace(' تومان', '')}
                      </div>
                      <div className="tabular-nums text-[11px] opacity-65">
                        تومان · {toPersianDigits(tier.duration_days)} روزه
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5">
                    {isCurrent ? (
                      <div
                        className={`arj-touch flex w-full items-center justify-center gap-1.5 rounded-[14px] text-[13.5px] font-extrabold ${
                          isFeatured
                            ? 'bg-[#f9c34f]/18 text-[#f9c34f]'
                            : 'bg-[#e3f6ee] text-[#1e9e6a]'
                        }`}
                      >
                        <Check aria-hidden="true" className="h-4 w-4" />
                        <span>اشتراک فعال شما</span>
                      </div>
                    ) : (
                      <Link
                        href={`/checkout?creatorId=${creator.id}&targetType=tier&targetId=${tier.id}`}
                        className={`flex w-full items-center justify-center text-[13.5px] ${
                          isFeatured ? 'arj-btn-gold' : 'arj-btn-secondary'
                        }`}
                      >
                        عضویت در این سطح
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      ) : (
        /* Posts Section */
        <section className="space-y-3 px-4">
          {/* Navy Membership Callout Strip */}
          {!activeSubscription && tiers.length > 0 && (
            <div className="arj-enter flex items-center gap-2.5 rounded-[18px] bg-[#0f2449] px-3.5 py-3 text-white">
              <Crown aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-[#f9c34f]" />
              <div className="flex-1 text-[12.5px] leading-[1.7]">
                <b className="font-extrabold">دسترسی کامل به مطالب ویژه</b>
                <div className="tabular-nums text-[#b9c5dd]">
                  شروع از {formatToman(tiers[0].price_toman)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  safeHaptic('selection');
                  setActiveSection('tiers');
                }}
                className="arj-btn-gold shrink-0 px-3 text-[13px]"
                style={{ minHeight: '40px' }}
              >
                مشاهده سطوح
              </button>
            </div>
          )}

          {/* Category Filter Chips */}
          {availableCats.length > 1 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
              <button
                type="button"
                onClick={() => {
                  safeHaptic('selection');
                  setSelectedCategory('all');
                }}
                className={`arj-chip ${
                  selectedCategory === 'all' ? 'arj-chip-active' : ''
                }`}
              >
                همه
              </button>
              {availableCats.map((catId) => (
                <button
                  key={catId}
                  type="button"
                  onClick={() => {
                    safeHaptic('selection');
                    setSelectedCategory(catId);
                  }}
                  className={`arj-chip ${
                    selectedCategory === catId ? 'arj-chip-active' : ''
                  }`}
                >
                  {getPostCategoryLabel(catId)}
                </button>
              ))}
            </div>
          )}

          {/* Post Cards (Exact pcard design) */}
          {filteredPosts.length === 0 ? (
            <EmptyState
              icon={<Lock aria-hidden="true" className="h-5 w-5 text-[#6b7690]" />}
              title="مطلبی در این دسته وجود ندارد"
            />
          ) : (
            <div className="space-y-3.5">
              {filteredPosts.map((post, idx) => {
                const previewSrc = getPostPreviewImage(
                  post.cover_image_url,
                  post.content_category
                );
                const isLockedPaid =
                  !post.unlocked && post.access_type !== 'free';

                return (
                  <Link
                    key={post.id}
                    href={`/p/${post.id}`}
                    style={{ animationDelay: `${idx * 35}ms` }}
                    className="arj-pcard arj-enter block"
                  >
                    <div className="relative h-[176px] w-full overflow-hidden rounded-[16px] bg-[#f4f6fa]">
                      <img
                        src={previewSrc}
                        alt={post.title}
                        width={640}
                        height={176}
                        loading="lazy"
                        className={`h-full w-full object-cover ${
                          isLockedPaid
                            ? 'scale-110 blur-md brightness-90'
                            : ''
                        }`}
                      />
                      {isLockedPaid && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#0f2449]/25">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f9c34f] px-3.5 py-1.5 text-xs font-extrabold text-[#0f2449]">
                            <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>
                              {post.access_type === 'single' &&
                              post.single_price_toman
                                ? formatToman(post.single_price_toman)
                                : 'محتوای ویژه'}
                            </span>
                          </span>
                        </div>
                      )}
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-white/92 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0f2449]">
                        {getPostCategoryLabel(post.content_category)}
                      </span>
                    </div>

                    <div className="px-1 pt-3 pb-0.5">
                      <div className="text-[12px] text-[#6b7690]">
                        {formatPersianDate(post.created_at)}
                      </div>
                      <h3 className="mt-1.5 text-[16px] font-extrabold text-[#0f2449]">
                        {post.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-[1.8] text-[#6b7690]">
                        {post.teaser_md}
                      </p>

                      <div className="mt-3 flex items-center gap-2 border-t border-[#e5e9f1] pt-3">
                        <span className="tabular-nums inline-flex items-center gap-1 text-[13px] font-bold text-[#0f2449]">
                          <Heart aria-hidden="true" className="h-[17px] w-[17px]" />
                          {toPersianDigits(post.likes_count)}
                        </span>
                        {post.has_attachment && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#f4f6fa] px-2.5 py-1 text-[12px] font-bold text-[#6b7690]">
                            <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
                            پیوست
                          </span>
                        )}
                        <span className="flex-1" />
                        {post.unlocked ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold ${
                              post.access_type === 'free'
                                ? 'bg-[#eef1f7] text-[#1c3a6e]'
                                : 'bg-[#e3f6ee] text-[#1e9e6a]'
                            }`}
                          >
                            {post.access_type !== 'free' && (
                              <Unlock aria-hidden="true" className="h-3 w-3" />
                            )}
                            {post.access_type === 'free' ? 'رایگان' : 'باز شده'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4d9] px-2.5 py-1 text-[12px] font-bold text-[#0f2449]">
                            <Lock aria-hidden="true" className="h-3 w-3" />
                            قفل
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
