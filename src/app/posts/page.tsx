'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Search,
  Lock,
  Unlock,
  Heart,
  Play,
  Paperclip,
  LayoutGrid,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import { EmptyState } from '@/components/EmptyState';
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
  POST_CONTENT_CATEGORIES,
  getPostCategoryLabel,
  getPostPreviewImage,
} from '@/lib/validators';

interface AllPostItem {
  id: string;
  creator_id: string;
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

function AllPostsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authStatus, apiFetch, getCached } = useAppContext();

  const initialCat = searchParams.get('category') || 'all';
  const [category, setCategory] = useState(initialCat);
  const [accessFilter, setAccessFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const cachedPosts = getCached<{ posts: AllPostItem[] }>('/api/posts')?.posts;
  const [posts, setPosts] = useState<AllPostItem[]>(cachedPosts || []);
  const [loading, setLoading] = useState(!cachedPosts);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    safeHideMainButton();
    const cleanup = safeSetBackButton(true, () => router.push('/'));
    return cleanup;
  }, [router]);

  const loadPosts = useCallback(async () => {
    if (!getCached('/api/posts')) {
      setLoading(true);
    }
    setError(null);
    const res = await apiFetch<{ posts: AllPostItem[] }>('/api/posts');
    if (res.ok && res.data) {
      setPosts(res.data.posts);
    } else if (!getCached('/api/posts')) {
      setError(res.error || 'خطا در دریافت مطالب.');
    }
    setLoading(false);
  }, [apiFetch, getCached]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadPosts();
    }
  }, [authStatus, loadPosts]);

  const normalizedQ = searchQuery.trim().toLowerCase();
  const filtered = posts.filter((p) => {
    if (category !== 'all' && p.content_category !== category) return false;
    if (accessFilter === 'free' && p.access_type !== 'free') return false;
    if (accessFilter === 'paid' && p.access_type === 'free') return false;
    if (
      normalizedQ &&
      !p.title.toLowerCase().includes(normalizedQ) &&
      !p.teaser_md.toLowerCase().includes(normalizedQ) &&
      !p.creator_title.toLowerCase().includes(normalizedQ)
    ) {
      return false;
    }
    return true;
  });

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-28 arj-safe-top">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.push('/')}
          aria-label="بازگشت"
          className="arj-iconbtn"
        >
          <ArrowRight aria-hidden="true" className="h-5 w-5" />
        </button>
        <h1 className="text-[18px] font-black text-[#0f2449]">همه مطالب</h1>
        <span className="tabular-nums rounded-full bg-[#f4f6fa] px-2.5 py-1 text-xs font-bold text-[#6b7690]">
          {toPersianDigits(filtered.length)} مورد
        </span>
      </div>

      {/* Search */}
      <div className="arj-search">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-[#0f2449]" />
        <label htmlFor="all-posts-search" className="sr-only">
          جستجو در مطالب
        </label>
        <input
          id="all-posts-search"
          type="search"
          autoComplete="off"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجو در مطالب…"
          className="h-full w-full bg-transparent text-sm font-semibold text-[#0f2449] placeholder:text-[#6b7690] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="پاک کردن"
            onClick={() => setSearchQuery('')}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#eef1f7] text-[#0f2449]"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Category Filter Chips */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
        <button
          type="button"
          onClick={() => {
            safeHaptic('selection');
            setCategory('all');
          }}
          className={`arj-chip ${category === 'all' ? 'arj-chip-active' : ''}`}
        >
          همه
        </button>
        {POST_CONTENT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              safeHaptic('selection');
              setCategory(cat.id);
            }}
            className={`arj-chip ${category === cat.id ? 'arj-chip-active' : ''}`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Access Filter */}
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

      {/* Posts List */}
      {loading || authStatus === 'loading' ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="arj-card h-64 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={<LayoutGrid aria-hidden="true" className="h-5 w-5 text-slate-400" />}
          title={error}
          actionLabel="تلاش مجدد"
          onAction={() => void loadPosts()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid aria-hidden="true" className="h-5 w-5 text-slate-400" />}
          title="مطلبی با این فیلتر یافت نشد"
          actionLabel="نمایش همه"
          onAction={() => {
            setCategory('all');
            setAccessFilter('all');
            setSearchQuery('');
          }}
        />
      ) : (
        <div className="space-y-4">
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
                {/* Preview Image (Blurred for locked paid content) */}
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

                  <span className="absolute top-2.5 right-2.5 rounded-full bg-white/92 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0f2449]">
                    {getPostCategoryLabel(post.content_category)}
                  </span>
                </div>

                {/* Card Body (Exact PostCard layout) */}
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
    </main>
  );
}

export default function AllPostsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
          <div className="arj-card h-12 animate-pulse" />
          <div className="arj-card h-56 animate-pulse" />
        </main>
      }
    >
      <AllPostsInner />
    </Suspense>
  );
}
