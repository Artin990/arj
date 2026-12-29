'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  Sparkles,
  Crown,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Play,
  Lock,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import { EmptyState } from '@/components/EmptyState';
import { CategoryTileIcon } from '@/components/CategoryTileIcons';
import {
  safeHideMainButton,
  safeSetBackButton,
  safeHaptic,
} from '@/lib/eitaa';
import {
  formatPersianDate,
  formatToman,
  toPersianDigits,
} from '@/lib/format';
import {
  getPostCategoryLabel,
  getPostPreviewImage,
} from '@/lib/validators';

interface ExploreCreator {
  id: string;
  slug: string;
  title: string;
  bio: string | null;
  category: string;
  posts_count: number;
  min_price_toman: number | null;
}

interface ActiveSub {
  id: string;
  creator_id: string;
  creator_slug: string;
  creator_title: string;
  tier_title: string;
  tier_price_toman: number;
  expires_at: string;
}

interface FeaturedPost {
  id: string;
  title: string;
  teaser_md: string;
  access_type: 'free' | 'tier' | 'single';
  content_category: string;
  cover_image_url: string | null;
  single_price_toman: number | null;
  likes_count: number;
  has_video: boolean;
  creator_slug: string;
  creator_title: string;
  unlocked: boolean;
}

interface ExplorePayload {
  creators: ExploreCreator[];
  mySubscriptions: ActiveSub[];
  myCreator: { id: string; slug: string; title: string } | null;
  featuredPosts: FeaturedPost[];
}

interface BentoItem {
  id: string;
  href: string;
  label: string;
  colSpan?: 2;
  rowSpan?: 1 | 2;
  big?: boolean;
  dark?: boolean;
  gold?: boolean;
  badge?: string;
}

const BENTO_TILES: BentoItem[] = [
  {
    id: 'educational',
    href: '/category/educational',
    label: 'آموزشی',
    colSpan: 2,
    rowSpan: 2,
    big: true,
    dark: true,
    badge: 'محبوب',
  },
  {
    id: 'studio',
    href: '/studio',
    label: 'لینک کانال',
    colSpan: 2,
    rowSpan: 1,
    gold: true,
    badge: 'سازندگان',
  },
  {
    id: 'article',
    href: '/category/article',
    label: 'مقاله',
    colSpan: 2,
    rowSpan: 1,
  },
  {
    id: 'podcast',
    href: '/category/podcast',
    label: 'پادکست',
    colSpan: 2,
    rowSpan: 1,
  },
  {
    id: 'recipe',
    href: '/category/recipe',
    label: 'آشپزی',
    colSpan: 2,
    rowSpan: 1,
  },
  {
    id: 'behind_scenes',
    href: '/category/behind_scenes',
    label: 'اختصاصی',
    colSpan: 2,
    rowSpan: 2,
    big: true,
    badge: 'ویژه',
  },
  {
    id: 'subs',
    href: '/?tab=subs',
    label: 'اشتراک‌ها',
    colSpan: 2,
    rowSpan: 1,
  },
  {
    id: 'all',
    href: '/posts',
    label: 'همه مطالب',
    colSpan: 2,
    rowSpan: 1,
  },
];

function HomeInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authStatus, apiFetch, getCached } = useAppContext();

  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'explore' | 'subs'>(
    tabParam === 'subs' ? 'subs' : 'explore'
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const initialCached = getCached<ExplorePayload>('/api/explore');
  const [data, setData] = useState<ExplorePayload | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);

  const slidePosts = (direction: 'next' | 'prev') => {
    const el = sliderRef.current;
    if (!el) return;
    safeHaptic('light');
    const delta = el.clientWidth * (direction === 'next' ? -1 : 1);
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  useEffect(() => {
    setActiveTab(tabParam === 'subs' ? 'subs' : 'explore');
  }, [tabParam]);

  useEffect(() => {
    safeHideMainButton();
    safeSetBackButton(false);
  }, []);

  const loadExplore = useCallback(async () => {
    if (!getCached('/api/explore')) {
      setLoading(true);
    }
    setError(null);
    const res = await apiFetch<ExplorePayload>('/api/explore');
    if (res.ok && res.data) {
      setData(res.data);
    } else if (!getCached('/api/explore')) {
      setError(res.error || 'خطا در بارگذاری اطلاعات.');
    }
    setLoading(false);
  }, [apiFetch, getCached]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadExplore();
    }
  }, [authStatus, loadExplore]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allPosts = data?.featuredPosts || [];
  const filteredPosts = allPosts.filter((p) => {
    if (!normalizedQuery) return true;
    return (
      p.title.toLowerCase().includes(normalizedQuery) ||
      p.creator_title.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredCreators = (data?.creators || []).filter((c) => {
    if (!normalizedQuery) return true;
    return (
      c.title.toLowerCase().includes(normalizedQuery) ||
      (c.bio || '').toLowerCase().includes(normalizedQuery)
    );
  });

  const countByCat = (catId: string) =>
    allPosts.filter((p) => p.content_category === catId).length;

  return (
    <main className="mx-auto max-w-lg space-y-5 px-4 pb-28 arj-safe-top">
      {/* V4 Header: ArjLogo + Search IconBtn */}
      <header className="flex items-center justify-between pt-1">
        <Link href="/" className="flex items-center gap-2.5">
          <img
            src="/images/arj-logo.png"
            alt="ارج"
            width={34}
            height={34}
            className="h-[34px] w-[34px] rounded-[11px] object-cover"
          />
          <span
            className="text-[20px] font-black tracking-tight text-[#0f2449]"
            translate="no"
          >
            ارج
          </span>
        </Link>

        <button
          type="button"
          aria-label="جستجو"
          onClick={() => {
            safeHaptic('selection');
            setSearchOpen((prev) => {
              if (prev) setSearchQuery('');
              return !prev;
            });
          }}
          className="arj-iconbtn"
        >
          {searchOpen ? (
            <X aria-hidden="true" className="h-5 w-5" />
          ) : (
            <Search aria-hidden="true" className="h-5 w-5" />
          )}
        </button>
      </header>

      {/* Expandable SearchBar */}
      {searchOpen && (
        <div className="arj-search arj-enter">
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-[#0f2449]" />
          <label htmlFor="home-search" className="sr-only">
            جستجو در ارج
          </label>
          <input
            id="home-search"
            name="search"
            type="search"
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در ارج…"
            className="h-full w-full bg-transparent text-sm font-semibold text-[#0f2449] placeholder:text-[#6b7690] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="پاک کردن"
              onClick={() => setSearchQuery('')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef1f7] text-[#0f2449]"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {activeTab === 'subs' ? (
        <section className="arj-enter space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-[19px] font-black text-[#0f2449]">اشتراک‌های من</h1>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="arj-btn-secondary inline-flex items-center px-3.5 text-xs"
            >
              خانه
            </button>
          </div>

          {loading || authStatus === 'loading' ? (
            <div className="space-y-3.5">
              {[1, 2].map((i) => (
                <div key={i} className="arj-card h-36 animate-pulse" />
              ))}
            </div>
          ) : data && data.mySubscriptions.length > 0 ? (
            <div className="space-y-3.5">
              {data.mySubscriptions.map((sub, idx) => {
                const isFirst = idx === 0;
                return (
                  <Link
                    key={sub.id}
                    href={`/c/${sub.creator_slug}`}
                    style={{ animationDelay: `${idx * 35}ms` }}
                    className={`arj-enter relative block overflow-hidden rounded-[22px] p-[18px] transition-transform active:scale-[0.985] ${
                      isFirst
                        ? 'bg-[#0f2449] text-white'
                        : 'bg-white text-[#0f2449] shadow-[inset_0_0_0_1.5px_#e5e9f1]'
                    }`}
                  >
                    {isFirst && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-8 -left-8 h-[120px] w-[120px] rounded-full border-[18px] border-[#f9c34f]/12"
                      />
                    )}

                    <div className="relative flex items-center gap-3">
                      <div
                        className={`flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[16px] text-[20px] font-black ${
                          isFirst
                            ? 'bg-[#f9c34f] text-[#0f2449]'
                            : 'bg-[#0f2449] text-[#f9c34f]'
                        }`}
                      >
                        {sub.creator_title.slice(0, 1)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-[16px] font-extrabold">
                          {sub.creator_title}
                        </h2>
                        <div className="mt-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${
                              isFirst
                                ? 'bg-[#f9c34f] text-[#0f2449]'
                                : 'bg-[#fff4d9] text-[#8a5a00]'
                            }`}
                          >
                            <Crown aria-hidden="true" className="h-3 w-3" />
                            {sub.tier_title}
                          </span>
                        </div>
                      </div>

                      <ChevronLeft aria-hidden="true" className="h-5 w-5 shrink-0 opacity-75" />
                    </div>

                    <div
                      className={`mt-4 flex border-t border-dashed pt-3.5 ${
                        isFirst ? 'border-white/20' : 'border-[#e5e9f1]'
                      }`}
                    >
                      <div className="flex-1">
                        <div className="text-[11.5px] opacity-65">تاریخ انقضا</div>
                        <div className="mt-0.5 text-sm font-extrabold">
                          {formatPersianDate(sub.expires_at)}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="text-[11.5px] opacity-65">مبلغ</div>
                        <div className="tabular-nums mt-0.5 text-sm font-extrabold">
                          {formatToman(sub.tier_price_toman)}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Crown aria-hidden="true" className="h-6 w-6 text-[#f2ae2e]" />}
              title="اشتراک فعالی ندارید"
              actionLabel="مشاهده سازندگان"
              onAction={() => router.push('/')}
            />
          )}
        </section>
      ) : (
        <>
          {/* Promotional / Featured Hero Banner Slot */}
          <section
            aria-label="بنر ویژه ارج"
            className="arj-enter relative min-h-[146px] overflow-hidden rounded-[24px] p-5 text-white shadow-[0_14px_30px_-10px_rgba(15,36,73,0.34)]"
            style={{
              background:
                'radial-gradient(circle at 18% 50%, rgba(249,195,79,0.24), transparent 54%), linear-gradient(128deg, #091734 0%, #0f2449 52%, #1b3b75 100%)',
            }}
          >
            {/* Subtle architectural rings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -left-10 h-40 w-40 rounded-full border-[16px] border-[#f9c34f]/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-16 left-20 h-36 w-36 rounded-full bg-[#f9c34f]/12 blur-2xl"
            />

            <div className="relative z-10 flex items-center justify-between gap-4">
              <div className="flex-1 space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f9c34f]/16 px-2.5 py-0.5 text-[11px] font-extrabold text-[#f9c34f]">
                  <Sparkles aria-hidden="true" className="h-3 w-3" />
                  <span>ویژه سازندگان</span>
                </span>

                <h1 className="text-[18px] font-black leading-[1.55] text-white">
                  باشگاه حامیان و محتوای ویژه
                </h1>

                <Link
                  href="/studio"
                  className="arj-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 text-[13px]"
                  style={{ borderRadius: '9999px', minHeight: '40px' }}
                >
                  <span>شروع در استودیو</span>
                  <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="relative shrink-0">
                <div
                  aria-hidden="true"
                  className="absolute -inset-2 rounded-full bg-[#f9c34f]/22 blur-xl"
                />
                <img
                  src="/images/arj-logo.png"
                  alt="نشان ارج"
                  width={88}
                  height={88}
                  className="relative h-[88px] w-[88px] rounded-[22px] object-cover shadow-xl ring-1 ring-[#f9c34f]/40"
                />
              </div>
            </div>
          </section>

          {/* V4 Bento Grid — Mixed-Size 4-Column Category Grid */}
          <section
            aria-label="بخش‌های محتوایی"
            className="grid grid-cols-4 auto-rows-[68px] gap-2.5"
          >
            {BENTO_TILES.map((tile, idx) => {
              const catCount = countByCat(tile.id);
              const bgClass = tile.dark
                ? 'bg-[#0f2449] text-white'
                : tile.gold
                ? 'bg-[#f9c34f] text-[#0f2449]'
                : 'bg-[#f4f6fa] text-[#0f2449] hover:bg-[#eef1f7]';

              return (
                <Link
                  key={tile.id}
                  href={tile.href}
                  onClick={() => safeHaptic('selection')}
                  style={{ animationDelay: `${idx * 24}ms` }}
                  className={`arj-enter relative flex overflow-hidden rounded-[20px] p-3 transition-transform duration-150 active:scale-[0.96] ${
                    tile.rowSpan === 2
                      ? 'col-span-2 row-span-2 flex-col items-start justify-between'
                      : 'col-span-2 row-span-1 flex-row items-center justify-between gap-1.5'
                  } ${bgClass}`}
                >
                  <div className="min-w-0">
                    <div
                      className={`font-extrabold leading-snug ${
                        tile.big ? 'text-[17px]' : 'text-[13.5px]'
                      }`}
                    >
                      {tile.label}
                    </div>
                    {tile.big && (
                      <div className="tabular-nums mt-0.5 text-[12px] opacity-70">
                        {toPersianDigits(catCount)} مطلب تازه
                      </div>
                    )}
                  </div>

                  <div
                    className={
                      tile.big
                        ? 'self-end scale-125 origin-bottom-left'
                        : 'shrink-0 scale-90'
                    }
                  >
                    <CategoryTileIcon id={tile.id} />
                  </div>

                  {tile.badge && (
                    <span
                      className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        tile.dark
                          ? 'bg-[#f9c34f] text-[#0f2449]'
                          : 'bg-[#0f2449] text-white'
                      }`}
                    >
                      {tile.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </section>

          {/* 2-Card FreshSlider */}
          <section className="arj-enter space-y-3 pt-1" style={{ animationDelay: '120ms' }}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-black text-[#0f2449]">
                تازه‌ترین مطالب ارج
              </h2>
              {filteredPosts.length > 2 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="اسلاید قبلی"
                    onClick={() => slidePosts('prev')}
                    className="arj-iconbtn-sm bg-[#f4f6fa] text-[#0f2449] hover:bg-[#eef1f7]"
                  >
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="اسلاید بعدی"
                    onClick={() => slidePosts('next')}
                    className="arj-iconbtn-sm bg-[#f4f6fa] text-[#0f2449] hover:bg-[#eef1f7]"
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {loading || authStatus === 'loading' ? (
              <div className="grid grid-cols-2 gap-3">
                {[1, 2].map((i) => (
                  <div key={i} className="arj-card h-44 animate-pulse" />
                ))}
              </div>
            ) : error ? (
              <EmptyState
                icon={<LayoutGrid aria-hidden="true" className="h-5 w-5 text-[#6b7690]" />}
                title={error}
                actionLabel="تلاش مجدد"
                onAction={() => void loadExplore()}
              />
            ) : filteredPosts.length === 0 ? (
              <EmptyState
                icon={<LayoutGrid aria-hidden="true" className="h-5 w-5 text-[#6b7690]" />}
                title="مطلبی یافت نشد"
                actionLabel="پاک کردن جستجو"
                onAction={() => setSearchQuery('')}
              />
            ) : (
              <div
                ref={sliderRef}
                className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1"
              >
                {filteredPosts.map((post) => {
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
                      className="group w-[calc(50%-6px)] shrink-0 snap-start"
                    >
                      <div className="relative aspect-[5/4] w-full overflow-hidden rounded-[20px] bg-[#f4f6fa]">
                        <img
                          src={previewSrc}
                          alt={post.title}
                          width={240}
                          height={192}
                          loading="lazy"
                          className={`h-full w-full object-cover transition-transform duration-200 ${
                            isLockedPaid
                              ? 'scale-110 blur-md brightness-90'
                              : 'group-hover:scale-105'
                          }`}
                        />

                        {isLockedPaid && (
                          <div className="absolute inset-0 flex items-center justify-center bg-[#0f2449]/25">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#f9c34f] px-2.5 py-1 text-[10.5px] font-extrabold text-[#0f2449]">
                              <Lock aria-hidden="true" className="h-3 w-3" />
                              <span>ویژه</span>
                            </span>
                          </div>
                        )}

                        {post.has_video && (
                          <span className="absolute right-2 bottom-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0f2449]/85 text-white">
                            <Play aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
                          </span>
                        )}

                        <span className="absolute top-2 right-2 rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-extrabold text-[#0f2449]">
                          {getPostCategoryLabel(post.content_category)}
                        </span>
                      </div>

                      <div className="mt-2 px-0.5">
                        <h3 className="truncate text-[14px] font-bold text-[#0f2449]">
                          {post.title}
                        </h3>
                        <p className="mt-0.5 truncate text-[12px] text-[#6b7690]">
                          {post.creator_title}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* CreatorsList (Exact CreatorRow design) */}
          <section className="arj-enter space-y-2.5 pt-1" style={{ animationDelay: '160ms' }}>
            <h2 className="text-[16px] font-black text-[#0f2449]">
              سازندگان برگزیده
            </h2>
            {loading || authStatus === 'loading' ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="arj-card h-[74px] animate-pulse" />
                ))}
              </div>
            ) : filteredCreators.length > 0 ? (
              <div className="space-y-2.5">
                {filteredCreators.map((creator, idx) => {
                  const avatarBg = [
                    'bg-[#0f2449] text-[#f9c34f]',
                    'bg-[#f9c34f] text-[#0f2449]',
                    'bg-[#1c3a6e] text-white',
                    'bg-[#fff4d9] text-[#0f2449]',
                  ][idx % 4];

                  return (
                    <Link
                      key={creator.id}
                      href={`/c/${creator.slug}`}
                      className="arj-crow"
                    >
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] text-[18px] font-black ${avatarBg}`}
                      >
                        {creator.title.slice(0, 1)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-[15px] font-extrabold text-[#0f2449]">
                          {creator.title}
                        </h3>
                        {creator.bio && (
                          <p className="mt-0.5 truncate text-[12.5px] text-[#6b7690]">
                            {creator.bio}
                          </p>
                        )}
                      </div>

                      <span className="tabular-nums shrink-0 rounded-full bg-[#f4f6fa] px-2.5 py-1 text-[12px] font-bold text-[#1c3a6e]">
                        {toPersianDigits(creator.posts_count)} مطلب
                      </span>

                      <span className="arj-iconbtn-sm bg-[#0f2449] text-white">
                        <ChevronLeft aria-hidden="true" className="h-[17px] w-[17px]" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<Sparkles aria-hidden="true" className="h-5 w-5 text-[#f2ae2e]" />}
                title="سازنده‌ای یافت نشد"
                actionLabel="ساخت صفحه"
                onAction={() => router.push('/studio')}
              />
            )}
          </section>
        </>
      )}
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
          <div className="h-10 animate-pulse rounded-xl bg-[#f4f6fa]" />
          <div className="h-20 animate-pulse rounded-[22px] bg-[#0f2449]/15" />
        </main>
      }
    >
      <HomeInner />
    </Suspense>
  );
}
