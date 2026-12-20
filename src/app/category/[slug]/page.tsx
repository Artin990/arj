'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Home,
  Lock,
  Unlock,
  Heart,
  Play,
  Paperclip,
  LayoutGrid,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import { EmptyState } from '@/components/EmptyState';
import { CategoryTileIcon } from '@/components/CategoryTileIcons';
import {
  safeHaptic,
  safeHideMainButton,
  safeSetBackButton,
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

interface CategoryPost {
  id: string;
  creator_slug: string;
  creator_title: string;
  title: string;
  teaser_md: string;
  access_type: 'free' | 'tier' | 'single';
  content_category: string;
  cover_image_url: string | null;
  single_price_toman: number | null;
  likes_count: number;
  created_at: string;
  has_video: boolean;
  has_attachment: boolean;
  unlocked: boolean;
}

export default function CategoryPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { authStatus, apiFetch, getCached } = useAppContext();

  const slug = params?.slug || 'educational';
  const cacheKey = `/api/posts?category=${encodeURIComponent(slug)}`;
  const cachedDirect = getCached<{ posts: CategoryPost[] }>(cacheKey)?.posts;
  const cachedAll = getCached<{ posts: CategoryPost[] }>('/api/posts')?.posts;
  const derivedCached =
    cachedDirect ??
    (cachedAll
      ? cachedAll.filter((p) => p.content_category === slug)
      : undefined);

  const [posts, setPosts] = useState<CategoryPost[]>(derivedCached || []);
  const [accessFilter, setAccessFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [loading, setLoading] = useState(!derivedCached);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    safeHideMainButton();
    const cleanup = safeSetBackButton(true, () => router.push('/'));
    return cleanup;
  }, [router]);

  const loadCategoryPosts = useCallback(async () => {
    if (!getCached(cacheKey)) {
      setLoading(true);
    }
    setError(null);
    const res = await apiFetch<{ posts: CategoryPost[] }>(cacheKey);
    if (res.ok && res.data) {
      setPosts(res.data.posts);
    } else if (!getCached(cacheKey)) {
      setError(res.error || 'خطا در دریافت مطالب.');
    }
    setLoading(false);
  }, [apiFetch, cacheKey, getCached]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadCategoryPosts();
    }
  }, [authStatus, loadCategoryPosts]);

  const title = getPostCategoryLabel(slug);
  const filtered = posts.filter((p) => {
    if (accessFilter === 'free') return p.access_type === 'free';
    if (accessFilter === 'paid') return p.access_type !== 'free';
    return true;
  });

  return (
    <main className="mx-auto max-w-lg pb-28">
      {/* Exact CategoryPage Soft-Gold Curved Header */}
      <section className="relative overflow-hidden rounded-b-[30px] bg-[#fff4d9] pb-[22px] arj-safe-top">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -left-10 h-[200px] w-[200px] rounded-full bg-[#f9c34f]/35"
        />

        <div className="relative z-10 flex gap-2 px-4 pt-1">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="arj-touch inline-flex items-center gap-1.5 rounded-[14px] bg-white px-3.5 text-[13px] font-extrabold text-[#0f2449] shadow-xs transition-transform active:scale-95"
          >
            <Home aria-hidden="true" className="h-4 w-4" />
            <span>خانه</span>
          </button>

          <Link
            href="/posts"
            className="arj-touch inline-flex items-center gap-1.5 rounded-[14px] bg-white px-3.5 text-[13px] font-extrabold text-[#0f2449] shadow-xs transition-transform active:scale-95"
          >
            <LayoutGrid aria-hidden="true" className="h-4 w-4" />
            <span>همه مطالب</span>
          </Link>
        </div>

        <div className="relative z-10 flex items-center px-5 pt-[18px]">
          <div className="flex-1">
            <h1 className="text-[23px] font-black text-[#0f2449]">{title}</h1>
            <div className="tabular-nums mt-1 text-[13px] font-bold text-[#8a5a00]">
              {toPersianDigits(filtered.length)} مطلب در این بخش
            </div>
          </div>

          <div className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-[28px] bg-white shadow-[0_10px_24px_rgba(242,174,46,0.3)]">
            <div className="scale-125">
              <CategoryTileIcon id={slug} />
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-4 px-4 pt-4">
        {/* Segmented Access Filter */}
        <div className="arj-seg">
          {(
            [
              ['all', 'همه'],
              ['free', 'رایگان'],
              ['paid', 'ویژه و پولی'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                safeHaptic('selection');
                setAccessFilter(key);
              }}
              className={`arj-seg-it ${
                accessFilter === key ? 'arj-seg-it-active' : ''
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content Cards (Exact pcard design) */}
        {loading || authStatus === 'loading' ? (
          <div className="space-y-3.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="arj-card h-64 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={<LayoutGrid aria-hidden="true" className="h-5 w-5 text-[#6b7690]" />}
            title={error}
            actionLabel="تلاش مجدد"
            onAction={() => void loadCategoryPosts()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<CategoryTileIcon id={slug} />}
            title="هنوز مطلبی در این بخش منتشر نشده است"
            actionLabel="مشاهده همه مطالب"
            onAction={() => router.push('/posts')}
          />
        ) : (
          <div className="space-y-3.5">
            {filtered.map((post, idx) => {
              const previewSrc = getPostPreviewImage(
                post.cover_image_url,
                post.content_category
              );
              const isLockedPaid = !post.unlocked && post.access_type !== 'free';

              return (
                <Link
                  key={post.id}
                  href={`/p/${post.id}`}
                  style={{ animationDelay: `${idx * 30}ms` }}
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
                        isLockedPaid ? 'scale-110 blur-md brightness-90' : ''
                      }`}
                    />

                    {isLockedPaid && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#0f2449]/25">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f9c34f] px-3.5 py-1.5 text-xs font-extrabold text-[#0f2449]">
                          <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>
                            {post.access_type === 'single' && post.single_price_toman
                              ? formatToman(post.single_price_toman)
                              : 'محتوای ویژه'}
                          </span>
                        </span>
                      </div>
                    )}

                    {post.has_video && (
                      <span className="absolute right-2.5 bottom-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#0f2449]/85 text-white">
                        <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                      </span>
                    )}
                  </div>

                  <div className="px-1 pt-3 pb-0.5">
                    <div className="flex items-center gap-1.5 text-[12px] text-[#6b7690]">
                      <span className="font-bold text-[#0f2449]">
                        {post.creator_title}
                      </span>
                      <i className="inline-block h-[3px] w-[3px] rounded-full bg-[#a3abbf]" />
                      <span>{formatPersianDate(post.created_at)}</span>
                    </div>

                    <h2 className="mt-1.5 text-[16px] font-extrabold text-[#0f2449]">
                      {post.title}
                    </h2>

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
      </div>
    </main>
  );
}
