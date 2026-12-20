'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  Copy,
  Share2,
  Upload,
  ImagePlus,
  Video,
  Paperclip,
  Trash2,
  X,
  Check,
  AlertTriangle,
  Plus,
  Eye,
  Shield,
  Bell,
  Crown,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import {
  ALLOWED_CATEGORIES,
  POST_CONTENT_CATEGORIES,
  PostContentCategory,
} from '@/lib/validators';
import {
  safeHaptic,
  safeHideMainButton,
  safeOpenEitaaLink,
  safeSetBackButton,
  safeShowAlert,
} from '@/lib/eitaa';
import {
  buildShareUrl,
  formatToman,
  toPersianDigits,
} from '@/lib/format';

interface StudioCreator {
  id: string;
  slug: string;
  title: string;
  bio: string | null;
  category: string;
  eitaa_channel_url: string;
}

interface StudioTier {
  id: string;
  title: string;
  description: string | null;
  price_toman: number;
  duration_days: number;
}

interface PublishedResult {
  postId: string;
  postTitle: string;
  channelLink: string;
  notification_status: 'sent' | 'partial' | 'quota_exceeded';
}

export default function StudioPage() {
  const router = useRouter();
  const { authStatus, apiFetch, getCached } = useAppContext();

  const cachedExplore = getCached<{ myCreator: StudioCreator | null }>(
    '/api/explore'
  );
  const [loading, setLoading] = useState(!cachedExplore);
  const [creator, setCreator] = useState<StudioCreator | null>(
    cachedExplore?.myCreator ?? null
  );
  const [tiers, setTiers] = useState<StudioTier[]>([]);
  const [tab, setTab] = useState<'post' | 'tiers' | 'profile'>('post');

  // Onboarding form
  const [obTitle, setObTitle] = useState('');
  const [obSlug, setObSlug] = useState('');
  const [obBio, setObBio] = useState('');
  const [obCategory, setObCategory] = useState<string>('education');
  const [obChannelUrl, setObChannelUrl] = useState('https://eitaa.com/');
  const [obTerms, setObTerms] = useState(false);
  const [obSubmitting, setObSubmitting] = useState(false);

  // Tier form
  const [tierTitle, setTierTitle] = useState('');
  const [tierDesc, setTierDesc] = useState('');
  const [tierPrice, setTierPrice] = useState('79000');
  const [tierSubmitting, setTierSubmitting] = useState(false);

  // Post form
  const [postTitle, setPostTitle] = useState('');
  const [contentCategory, setContentCategory] =
    useState<PostContentCategory>('educational');
  const [accessType, setAccessType] = useState<'free' | 'tier' | 'single'>('tier');
  const [minTierId, setMinTierId] = useState<string>('');
  const [singlePrice, setSinglePrice] = useState('49000');
  const [teaserMd, setTeaserMd] = useState('');
  const [bodyMd, setBodyMd] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [mediaImages, setMediaImages] = useState<string[]>([]);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [isScreenProtected, setIsScreenProtected] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState<PublishedResult | null>(null);

  // Profile edit form
  const [editTitle, setEditTitle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCategory, setEditCategory] = useState<string>('education');
  const [editChannelUrl, setEditChannelUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    safeHideMainButton();
    const cleanup = safeSetBackButton(true, () => router.push('/'));
    return cleanup;
  }, [router]);

  const loadStudio = useCallback(async () => {
    if (!getCached('/api/explore')) {
      setLoading(true);
    }
    const res = await apiFetch<{ myCreator: StudioCreator | null }>('/api/explore');
    if (res.ok && res.data?.myCreator) {
      const c = res.data.myCreator;
      setCreator(c);
      setEditTitle(c.title);
      setEditBio(c.bio || '');
      setEditCategory(c.category);
      setEditChannelUrl(c.eitaa_channel_url);

      const detailRes = await apiFetch<{ tiers: StudioTier[] }>(
        `/api/creators/${encodeURIComponent(c.id)}`
      );
      if (detailRes.ok && detailRes.data) {
        setTiers(detailRes.data.tiers);
        if (detailRes.data.tiers[0]) {
          setMinTierId(detailRes.data.tiers[0].id);
        }
      }
    } else {
      setCreator(null);
    }
    setLoading(false);
  }, [apiFetch, getCached]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadStudio();
    }
  }, [authStatus, loadStudio]);

  const handleCreateCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    setObSubmitting(true);
    const res = await apiFetch<{ creator: StudioCreator }>('/api/creators', {
      method: 'POST',
      body: JSON.stringify({
        title: obTitle,
        slug: obSlug.toLowerCase(),
        bio: obBio,
        category: obCategory,
        eitaaChannelUrl: obChannelUrl,
        acceptedTerms: obTerms,
      }),
    });
    setObSubmitting(false);

    if (res.ok && res.data?.creator) {
      safeHaptic('success');
      await loadStudio();
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در ثبت صفحه سازنده.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creator) return;
    setSavingProfile(true);
    const res = await apiFetch<{ creator: StudioCreator }>(
      `/api/creators/${encodeURIComponent(creator.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle,
          bio: editBio,
          category: editCategory,
          eitaaChannelUrl: editChannelUrl,
        }),
      }
    );
    setSavingProfile(false);
    if (res.ok && res.data?.creator) {
      setCreator(res.data.creator);
      safeHaptic('success');
      void safeShowAlert('پروفایل ذخیره شد.');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در ذخیره پروفایل.');
    }
  };

  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creator) return;
    setTierSubmitting(true);
    const res = await apiFetch<{ tiers: StudioTier[] }>(
      `/api/creators/${encodeURIComponent(creator.id)}/tiers`,
      {
        method: 'POST',
        body: JSON.stringify({
          title: tierTitle,
          description: tierDesc,
          priceToman: Number(tierPrice),
          durationDays: 30,
          sortOrder: tiers.length + 1,
        }),
      }
    );
    setTierSubmitting(false);
    if (res.ok && res.data?.tiers) {
      setTiers(res.data.tiers);
      setTierTitle('');
      setTierDesc('');
      if (!minTierId && res.data.tiers[0]) {
        setMinTierId(res.data.tiers[0].id);
      }
      safeHaptic('success');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در ثبت سطح عضویت.');
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', 'cover');

    const res = await apiFetch<{ url: string }>('/api/uploads?kind=cover', {
      method: 'POST',
      body: formData,
    });
    setUploadingCover(false);
    e.target.value = '';

    if (res.ok && res.data) {
      setCoverImageUrl(res.data.url);
      safeHaptic('success');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در بارگذاری تصویر شاخص.');
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remaining = Math.max(0, 8 - mediaImages.length);
    const batch = files.slice(0, remaining);
    if (batch.length === 0) {
      void safeShowAlert('حداکثر ۸ تصویر در گالری مجاز است.');
      e.target.value = '';
      return;
    }

    setUploadingGallery(true);
    const uploaded: string[] = [];
    for (const file of batch) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', 'gallery');
      const res = await apiFetch<{ url: string }>('/api/uploads?kind=gallery', {
        method: 'POST',
        body: formData,
      });
      if (res.ok && res.data?.url) {
        uploaded.push(res.data.url);
      } else {
        void safeShowAlert(res.error || 'خطا در بارگذاری تصویر.');
        break;
      }
    }
    setUploadingGallery(false);
    e.target.value = '';
    if (uploaded.length > 0) {
      setMediaImages((prev) => [...prev, ...uploaded]);
      safeHaptic('success');
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', 'video');

    const res = await apiFetch<{ url: string }>('/api/uploads?kind=video', {
      method: 'POST',
      body: formData,
    });
    setUploadingVideo(false);
    e.target.value = '';

    if (res.ok && res.data?.url) {
      setVideoUrl(res.data.url);
      safeHaptic('success');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در بارگذاری ویدیو.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch<{ url: string; fileName: string }>('/api/uploads', {
      method: 'POST',
      body: formData,
    });
    setUploading(false);
    e.target.value = '';

    if (res.ok && res.data) {
      setAttachmentUrl(res.data.url);
      setAttachmentName(res.data.fileName);
      safeHaptic('success');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در بارگذاری پیوست.');
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creator) return;
    setPublishing(true);

    const res = await apiFetch<{
      post: { id: string; title: string };
      channelLink: string;
      notification_status: 'sent' | 'partial' | 'quota_exceeded';
    }>(`/api/creators/${encodeURIComponent(creator.id)}/posts`, {
      method: 'POST',
      body: JSON.stringify({
        title: postTitle,
        contentCategory,
        accessType,
        minTierId: accessType === 'tier' ? minTierId || null : null,
        singlePriceToman: accessType === 'single' ? Number(singlePrice) : null,
        teaserMd,
        bodyMd,
        coverImageUrl: coverImageUrl.trim() || null,
        mediaImages,
        videoUrl: videoUrl.trim() || null,
        attachmentUrl: attachmentUrl.trim() || null,
        attachmentName: attachmentName.trim() || null,
        isScreenProtected,
      }),
    });

    setPublishing(false);

    if (res.ok && res.data) {
      safeHaptic('success');
      setPublished({
        postId: res.data.post.id,
        postTitle: res.data.post.title,
        channelLink: res.data.channelLink,
        notification_status: res.data.notification_status,
      });
      setPostTitle('');
      setTeaserMd('');
      setBodyMd('');
      setCoverImageUrl('');
      setMediaImages([]);
      setVideoUrl('');
      setAttachmentUrl('');
      setAttachmentName('');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در انتشار مطلب.');
    }
  };

  const handleCopyChannelLink = async () => {
    if (!published) return;
    try {
      await navigator.clipboard.writeText(published.channelLink);
      safeHaptic('success');
      void safeShowAlert('لینک دکمه کانال کپی شد.');
    } catch {
      void safeShowAlert('امکان کپی خودکار وجود ندارد.');
    }
  };

  const handleSharePublished = () => {
    if (!published) return;
    safeHaptic('light');
    const shareUrl = buildShareUrl(published.channelLink, published.postTitle);
    safeOpenEitaaLink(shareUrl);
  };

  if (loading || authStatus === 'loading') {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 pb-28 arj-safe-top">
        <div className="arj-card h-48 animate-pulse" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-28 arj-safe-top">
      {/* TopBar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.push('/')}
          aria-label="بازگشت"
          className="arj-iconbtn"
        >
          <ArrowRight aria-hidden="true" className="h-5 w-5" />
        </button>
        <h1 className="text-[18px] font-black text-[#0f2449]">پنل سازنده</h1>
        {creator ? (
          <Link
            href={`/c/${creator.slug}`}
            className="arj-btn-secondary inline-flex items-center gap-1.5 px-3 text-xs"
          >
            <Eye aria-hidden="true" className="h-4 w-4" />
            <span>صفحه من</span>
          </Link>
        ) : (
          <div className="w-11" />
        )}
      </div>

      {!creator ? (
        /* StudioOnboard exact design */
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-[22px] bg-[#0f2449] p-4 text-white">
            <div className="flex-1 text-[16px] font-black leading-7">
              صفحه سازنده‌ات را بساز
            </div>
            <img
              src="/images/arj-logo.png"
              alt="ارج"
              width={64}
              height={64}
              className="h-16 w-16 rounded-[18px] object-cover ring-1 ring-[#f9c34f]/35"
            />
          </div>

          <form onSubmit={handleCreateCreator} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-[13px] font-bold text-[#0f2449]">
                عنوان صفحه
              </label>
              <input
                type="text"
                required
                value={obTitle}
                onChange={(e) => setObTitle(e.target.value)}
                placeholder="مثال: استودیو طراحی"
                className="arj-input w-full focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-bold text-[#0f2449]">
                شناسه انگلیسی
              </label>
              <div className="flex h-[50px] items-center rounded-[14px] bg-[#f4f6fa] px-3.5">
                <input
                  type="text"
                  required
                  dir="ltr"
                  spellCheck={false}
                  value={obSlug}
                  onChange={(e) => setObSlug(e.target.value)}
                  placeholder="my-studio"
                  className="h-full w-full bg-transparent text-sm font-semibold text-[#0f2449] focus:outline-none"
                />
                <span dir="ltr" className="text-xs font-bold text-[#a3abbf]">
                  /c/
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[13px] font-bold text-[#0f2449]">
                دسته‌بندی مجاز
              </label>
              <div className="flex flex-wrap gap-2">
                {ALLOWED_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      safeHaptic('selection');
                      setObCategory(cat.id);
                    }}
                    className={`arj-chip ${
                      obCategory === cat.id ? 'arj-chip-active' : ''
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-bold text-[#0f2449]">
                نشانی کانال
              </label>
              <input
                type="url"
                required
                dir="ltr"
                spellCheck={false}
                value={obChannelUrl}
                onChange={(e) => setObChannelUrl(e.target.value)}
                placeholder="https://eitaa.com/channel_id"
                className="arj-input w-full focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-bold text-[#0f2449]">
                معرفی کوتاه
              </label>
              <textarea
                rows={3}
                value={obBio}
                onChange={(e) => setObBio(e.target.value)}
                placeholder="درباره صفحه خود بنویسید…"
                className="w-full rounded-[14px] bg-[#f4f6fa] p-3.5 text-sm text-[#0f2449] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 py-1 text-[13px] leading-[1.8] text-[#0f2449]">
              <input
                type="checkbox"
                checked={obTerms}
                onChange={(e) => setObTerms(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-[#0f2449]"
              />
              <span>
                قوانین محتوایی ارج را می‌پذیرم و متعهد به عدم انتشار موضوعات ممنوعه
                هستم.
              </span>
            </label>

            <button
              type="submit"
              disabled={obSubmitting || !obTerms}
              className="arj-btn-gold inline-flex w-full items-center justify-center gap-1.5 text-[14px]"
              style={{ minHeight: '50px' }}
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{obSubmitting ? 'در حال ثبت…' : 'ایجاد صفحه'}</span>
            </button>
          </form>
        </div>
      ) : (
        <>
          {/* StudioTabs */}
          <div className="arj-seg">
            {(
              [
                ['post', 'انتشار مطلب'],
                ['tiers', 'سطوح عضویت'],
                ['profile', 'پروفایل'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  safeHaptic('selection');
                  setTab(key);
                }}
                className={`arj-seg-it text-[13px] ${
                  tab === key ? 'arj-seg-it-active' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'post' && (
            <div className="space-y-4">
              {/* StudioResult exact design */}
              {published && (
                <section className="arj-enter space-y-3">
                  <div className="rounded-[22px] bg-[#0f2449] p-[18px] text-center text-white">
                    <div className="mx-auto flex h-[54px] w-[54px] items-center justify-center rounded-full bg-[#f9c34f] text-[#0f2449]">
                      <Check aria-hidden="true" className="h-7 w-7" strokeWidth={2.6} />
                    </div>
                    <div className="mt-2.5 text-[18px] font-black">
                      مطلب منتشر شد
                    </div>
                  </div>

                  {/* Notification Quota Status Card */}
                  <div className="arj-card p-4">
                    <div className="mb-2.5 flex items-center gap-1.5 text-[14px] font-extrabold text-[#0f2449]">
                      <Bell aria-hidden="true" className="h-[18px] w-[18px]" />
                      <span>وضعیت اعلان</span>
                    </div>

                    {(
                      [
                        ['sent', 'ارسال کامل', '#1e9e6a', '#e3f6ee'],
                        ['partial', 'ارسال ناقص', '#8a5a00', '#fff4d9'],
                        ['quota_exceeded', 'سهمیه تمام شد', '#d64545', '#fce9e9'],
                      ] as const
                    ).map(([k, label, color, bg]) => {
                      const isActive = published.notification_status === k;
                      return (
                        <div
                          key={k}
                          className="mb-1 flex items-center gap-2.5 rounded-[14px] p-2.5"
                          style={{
                            background: isActive ? bg : 'transparent',
                            opacity: isActive ? 1 : 0.42,
                          }}
                        >
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                            style={{ background: bg, color }}
                          >
                            {k === 'sent' ? (
                              <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            ) : k === 'partial' ? (
                              <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                            ) : (
                              <X aria-hidden="true" className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <b className="flex-1 text-[13.5px]" style={{ color }}>
                            {label}
                          </b>
                          <span dir="ltr" className="text-[11px] text-[#a3abbf]">
                            {k}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Channel Link Builder */}
                  <div className="arj-card p-4">
                    <div className="mb-2 text-[13px] font-bold text-[#0f2449]">
                      لینک دکمه کانال
                    </div>
                    <div
                      dir="ltr"
                      className="break-all rounded-[14px] bg-[#f4f6fa] px-3.5 py-3 text-[12px] font-semibold text-[#1c3a6e]"
                    >
                      {published.channelLink}
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyChannelLink()}
                        className="arj-btn-secondary inline-flex flex-1 items-center justify-center gap-1.5 text-[13px]"
                      >
                        <Copy aria-hidden="true" className="h-4 w-4" />
                        <span>کپی لینک</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSharePublished}
                        className="arj-btn-gold inline-flex flex-1 items-center justify-center gap-1.5 text-[13px]"
                      >
                        <Share2 aria-hidden="true" className="h-4 w-4" />
                        <span>اشتراک در کانال</span>
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* StudioPublish exact form */}
              <form onSubmit={handlePublishPost} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-bold text-[#0f2449]">
                    عنوان مطلب
                  </label>
                  <input
                    type="text"
                    required
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="عنوان جذاب مطلب…"
                    className="arj-input w-full focus:outline-none"
                  />
                </div>

                {/* Horizontal Category Chips */}
                <div className="space-y-2">
                  <label className="block text-[13px] font-bold text-[#0f2449]">
                    دسته‌بندی محتوایی
                  </label>
                  <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
                    {POST_CONTENT_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          safeHaptic('selection');
                          setContentCategory(cat.id);
                        }}
                        className={`arj-chip ${
                          contentCategory === cat.id ? 'arj-chip-active' : ''
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cover Image */}
                <div className="space-y-2">
                  <label className="block text-[13px] font-bold text-[#0f2449]">
                    تصویر شاخص
                  </label>
                  {coverImageUrl ? (
                    <div className="relative overflow-hidden rounded-[18px] bg-[#f4f6fa]">
                      <img
                        src={coverImageUrl}
                        alt="تصویر شاخص"
                        className="h-[140px] w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="حذف تصویر"
                        onClick={() => setCoverImageUrl('')}
                        className="arj-iconbtn-sm absolute top-2 left-2 bg-white text-[#d64545] shadow-sm"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex h-[96px] w-full cursor-pointer items-center justify-center gap-2 rounded-[18px] border-[1.5px] border-dashed border-[#a3abbf] text-xs font-bold text-[#6b7690] transition-colors hover:bg-[#f4f6fa]">
                      <ImagePlus aria-hidden="true" className="h-5 w-5" />
                      <span>
                        {uploadingCover ? 'در حال بارگذاری…' : 'انتخاب تصویر شاخص (PNG / JPG / WebP)'}
                      </span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        onChange={(e) => void handleCoverUpload(e)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Access Type */}
                <div className="space-y-2.5">
                  <label className="block text-[13px] font-bold text-[#0f2449]">
                    نوع دسترسی
                  </label>
                  <div className="arj-seg">
                    {(
                      [
                        ['free', 'رایگان'],
                        ['tier', 'اعضا'],
                        ['single', 'تک‌فروشی'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          safeHaptic('selection');
                          setAccessType(k);
                        }}
                        className={`arj-seg-it ${
                          accessType === k ? 'arj-seg-it-active' : ''
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {accessType === 'tier' && tiers.length > 0 && (
                    <div className="flex gap-2">
                      {tiers.map((t) => {
                        const selected = minTierId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              safeHaptic('selection');
                              setMinTierId(t.id);
                            }}
                            className="flex h-[46px] flex-1 items-center justify-center rounded-[14px] px-2 text-[13px] font-bold transition-colors"
                            style={{
                              background: selected ? '#fff4d9' : '#ffffff',
                              boxShadow: `inset 0 0 0 1.5px ${
                                selected ? '#f9c34f' : '#e5e9f1'
                              }`,
                            }}
                          >
                            <span className="truncate">{t.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {accessType === 'single' && (
                    <div className="flex h-[50px] items-center rounded-[14px] bg-[#f4f6fa] px-3.5">
                      <input
                        type="number"
                        min={10000}
                        required
                        dir="ltr"
                        value={singlePrice}
                        onChange={(e) => setSinglePrice(e.target.value)}
                        className="h-full w-full bg-transparent text-sm font-bold text-[#0f2449] focus:outline-none"
                      />
                      <span className="text-xs font-bold text-[#6b7690]">تومان</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[13px] font-bold text-[#0f2449]">
                    پیش‌نمایش عمومی
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={teaserMd}
                    onChange={(e) => setTeaserMd(e.target.value)}
                    placeholder="چکیده قابل مشاهده برای همه…"
                    className="w-full rounded-[14px] bg-[#f4f6fa] p-3.5 text-sm text-[#0f2449] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[13px] font-bold text-[#0f2449]">
                    متن کامل مطلب
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={bodyMd}
                    onChange={(e) => setBodyMd(e.target.value)}
                    placeholder="متن مطلب را بنویسید…"
                    className="w-full rounded-[14px] bg-[#f4f6fa] p-3.5 text-sm text-[#0f2449] focus:outline-none"
                  />
                </div>

                {/* 4-Column Gallery Grid */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-bold text-[#0f2449]">
                      گالری تصاویر ویژه
                    </span>
                    <span className="tabular-nums text-[#a3abbf]">
                      {toPersianDigits(mediaImages.length)} از {toPersianDigits(8)}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {mediaImages.map((img, idx) => (
                      <div
                        key={`${img}-${idx}`}
                        className="relative h-[74px] overflow-hidden rounded-[14px] bg-[#f4f6fa]"
                      >
                        <img
                          src={img}
                          alt={`تصویر ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label="حذف"
                          onClick={() =>
                            setMediaImages((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-lg bg-white/95 text-[#d64545]"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    {mediaImages.length < 8 && (
                      <label className="flex h-[74px] cursor-pointer items-center justify-center rounded-[14px] border-[1.5px] border-dashed border-[#a3abbf] text-[#6b7690] transition-colors hover:bg-[#f4f6fa]">
                        <Plus aria-hidden="true" className="h-5 w-5" />
                        <span className="sr-only">
                          {uploadingGallery ? 'در حال بارگذاری' : 'افزودن عکس'}
                        </span>
                        <input
                          type="file"
                          multiple
                          accept=".png,.jpg,.jpeg,.webp"
                          onChange={(e) => void handleGalleryUpload(e)}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* 2-Column Dashed Upload Tiles: Video & Attachment */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-[#a3abbf] p-3 transition-colors hover:bg-[#f4f6fa]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#f4f6fa] text-[#0f2449]">
                      <Video aria-hidden="true" className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#0f2449]">
                        {uploadingVideo ? 'در حال آپلود…' : 'ویدیو'}
                      </div>
                      <div className="truncate text-[11px] text-[#a3abbf]">
                        {videoUrl ? 'بارگذاری شد' : 'MP4 / WebM'}
                      </div>
                    </div>
                    <input
                      type="file"
                      accept=".mp4,.webm"
                      onChange={(e) => void handleVideoUpload(e)}
                      className="hidden"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-[#a3abbf] p-3 transition-colors hover:bg-[#f4f6fa]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#f4f6fa] text-[#0f2449]">
                      <Paperclip aria-hidden="true" className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#0f2449]">
                        {uploading ? 'در حال آپلود…' : 'پیوست تکمیلی'}
                      </div>
                      <div className="truncate text-[11px] text-[#a3abbf]">
                        {attachmentName || 'اختیاری'}
                      </div>
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.mp3,.m4a,.png,.jpg,.webp,.epub"
                      onChange={(e) => void handleFileUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                {videoUrl && (
                  <div className="space-y-2 rounded-[16px] bg-[#f4f6fa] p-2.5">
                    <video
                      src={videoUrl}
                      controls
                      playsInline
                      className="max-h-48 w-full rounded-[12px] bg-black"
                    />
                    <button
                      type="button"
                      onClick={() => setVideoUrl('')}
                      className="w-full py-1 text-xs font-bold text-[#d64545]"
                    >
                      حذف ویدیو
                    </button>
                  </div>
                )}

                {attachmentUrl && (
                  <div className="flex items-center justify-between rounded-[14px] bg-[#f4f6fa] px-3 py-2 text-xs">
                    <span className="truncate font-bold text-[#0f2449]">
                      {attachmentName || attachmentUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentUrl('');
                        setAttachmentName('');
                      }}
                      className="font-bold text-[#d64545]"
                    >
                      حذف
                    </button>
                  </div>
                )}

                {/* Screen Protection Toggle Row */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isScreenProtected}
                  onClick={() => {
                    safeHaptic('selection');
                    setIsScreenProtected((prev) => !prev);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[16px] bg-[#f4f6fa] p-3 text-right"
                >
                  <Shield aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-[#0f2449]" />
                  <span className="flex-1 text-[13.5px] font-bold text-[#0f2449]">
                    محافظت نمایشگر و واترمارک
                  </span>
                  <span
                    className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-[3px] transition-colors ${
                      isScreenProtected ? 'bg-[#0f2449]' : 'bg-[#d4dae6]'
                    }`}
                  >
                    <span
                      className={`h-[22px] w-[22px] rounded-full transition-transform ${
                        isScreenProtected
                          ? '-translate-x-5 bg-[#f9c34f]'
                          : 'translate-x-0 bg-white'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={publishing}
                  className="arj-btn-primary inline-flex w-full items-center justify-center gap-2 text-[14px]"
                  style={{ minHeight: '50px' }}
                >
                  <Upload aria-hidden="true" className="h-4 w-4" />
                  <span>{publishing ? 'در حال انتشار…' : 'انتشار مطلب'}</span>
                </button>
              </form>
            </div>
          )}

          {tab === 'tiers' && (
            /* StudioTiers exact design */
            <div className="space-y-4">
              {tiers.length > 0 && (
                <div className="space-y-2">
                  {tiers.map((t, i) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-2.5 rounded-[18px] bg-[#f4f6fa] p-3.5"
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ${
                          i > 0
                            ? 'bg-[#f9c34f] text-[#0f2449]'
                            : 'bg-[#0f2449] text-[#f9c34f]'
                        }`}
                      >
                        <Crown aria-hidden="true" className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-extrabold text-[#0f2449]">
                          {t.title}
                        </div>
                        {t.description && (
                          <div className="truncate text-[12px] text-[#6b7690]">
                            {t.description}
                          </div>
                        )}
                      </div>
                      <b className="tabular-nums text-[14px] font-black text-[#0f2449]">
                        {formatToman(t.price_toman).replace(' تومان', '')}
                      </b>
                    </div>
                  ))}
                </div>
              )}

              {tiers.length < 3 && (
                <form onSubmit={handleAddTier} className="arj-card space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <b className="text-[14px] font-extrabold text-[#0f2449]">
                      افزودن سطح عضویت
                    </b>
                    <span className="tabular-nums text-[12px] text-[#a3abbf]">
                      {toPersianDigits(tiers.length)} از {toPersianDigits(3)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-bold">عنوان</label>
                    <input
                      type="text"
                      required
                      value={tierTitle}
                      onChange={(e) => setTierTitle(e.target.value)}
                      placeholder="مثلاً حامی نقره‌ای"
                      className="arj-input w-full focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-bold">مزایا</label>
                    <textarea
                      rows={2}
                      value={tierDesc}
                      onChange={(e) => setTierDesc(e.target.value)}
                      placeholder="چه چیزی دریافت می‌کنند؟"
                      className="w-full rounded-[14px] bg-[#f4f6fa] p-3.5 text-sm text-[#0f2449] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-bold">قیمت</label>
                    <div className="flex h-[50px] items-center rounded-[14px] bg-[#f4f6fa] px-3.5">
                      <input
                        type="number"
                        min={10000}
                        required
                        dir="ltr"
                        value={tierPrice}
                        onChange={(e) => setTierPrice(e.target.value)}
                        className="h-full w-full bg-transparent text-sm font-bold text-[#0f2449] focus:outline-none"
                      />
                      <span className="text-xs font-bold text-[#6b7690]">تومان</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={tierSubmitting}
                    className="arj-btn-primary inline-flex w-full items-center justify-center gap-1.5 text-[14px]"
                    style={{ minHeight: '48px' }}
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    <span>{tierSubmitting ? 'در حال ثبت…' : 'افزودن سطح'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'profile' && (
            /* StudioProfile exact design */
            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-[13px] font-bold text-[#0f2449]">
                  عنوان صفحه
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="arj-input w-full focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-[13px] font-bold text-[#0f2449]">
                  دسته‌بندی
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALLOWED_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        safeHaptic('selection');
                        setEditCategory(cat.id);
                      }}
                      className={`arj-chip ${
                        editCategory === cat.id ? 'arj-chip-active' : ''
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-bold text-[#0f2449]">
                  نشانی کانال
                </label>
                <input
                  type="url"
                  required
                  dir="ltr"
                  value={editChannelUrl}
                  onChange={(e) => setEditChannelUrl(e.target.value)}
                  className="arj-input w-full focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-bold text-[#0f2449]">
                  معرفی
                </label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded-[14px] bg-[#f4f6fa] p-3.5 text-sm text-[#0f2449] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="arj-btn-gold inline-flex w-full items-center justify-center gap-1.5 text-[14px]"
                style={{ minHeight: '50px' }}
              >
                <Check aria-hidden="true" className="h-4 w-4" />
                <span>{savingProfile ? 'در حال ذخیره…' : 'ذخیره تغییرات'}</span>
              </button>
            </form>
          )}
        </>
      )}
    </main>
  );
}
