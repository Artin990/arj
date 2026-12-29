'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  KeyRound,
  Users,
  Sparkles,
  FileText,
  Ticket,
  TrendingUp,
  LogOut,
  Trash2,
  Plus,
  RefreshCw,
  ExternalLink,
  Search,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Flag,
  Eye,
  BadgeCheck,
} from 'lucide-react';
import { formatToman, toPersianDigits } from '@/lib/format';
import { getPostCategoryLabel } from '@/lib/validators';

type AdminTab = 'dashboard' | 'review' | 'creators' | 'posts' | 'coupons' | 'security';
type LogSubTab = 'moderation' | 'audit' | 'logins';

interface AdminOverview {
  kpi: {
    users: number;
    creators: number;
    posts: number;
    activeSubscriptions: number;
    paidOrders: number;
    totalRevenueToman: number;
    blockedAttempts24h: number;
    pendingReviewPosts: number;
    pendingCreators: number;
    openReports: number;
  };
  creators: Array<{
    id: string;
    slug: string;
    title: string;
    category: string;
    eitaa_channel_url: string;
    verification_status: 'pending' | 'verified' | 'rejected';
    verification_note: string | null;
    created_at: string;
    posts_count: number;
    active_subs_count: number;
  }>;
  posts: Array<{
    id: string;
    title: string;
    access_type: string;
    content_category: string;
    moderation_status: 'pending_review' | 'approved' | 'rejected';
    moderation_note: string | null;
    cover_image_url: string | null;
    video_url: string | null;
    attachment_url: string | null;
    attachment_name: string | null;
    media_images: string[];
    single_price_toman: number | null;
    likes_count: number;
    created_at: string;
    creator_title: string;
    creator_slug: string;
  }>;
  coupons: Array<{
    id: string;
    code: string;
    discount_percent: number;
    max_uses: number;
    used_count: number;
    expires_at: string | null;
    is_active: boolean;
    creator_title: string | null;
  }>;
  orders: Array<{
    id: string;
    target_type: string;
    gross_amount_toman: number;
    discount_amount_toman: number;
    net_amount_toman: number;
    coupon_code: string | null;
    status: string;
    created_at: string;
    creator_title: string;
    user_name: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    ip_address: string | null;
    meta_json: Record<string, unknown>;
    created_at: string;
  }>;
  moderationLogs: Array<{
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
  }>;
  loginAttempts: Array<{
    id: string;
    ip_address: string;
    username: string | null;
    succeeded: boolean;
    created_at: string;
  }>;
  reports: Array<{
    id: string;
    target_type: 'post' | 'creator';
    target_id: string;
    reason: string;
    details: string | null;
    status: 'open' | 'reviewed' | 'dismissed';
    created_at: string;
  }>;
}

const AUDIT_LABELS: Record<string, string> = {
  admin_login_success: 'ورود موفق',
  admin_login_failed: 'ورود ناموفق',
  admin_login_rate_limited: 'مسدودسازی موقت IP',
  admin_logout: 'خروج',
  admin_revoke_all_sessions: 'لغو همه نشست‌ها',
  creator_deleted: 'حذف سازنده',
  creator_verification_updated: 'تغییر وضعیت احراز هویت سازنده',
  post_deleted: 'حذف مطلب',
  post_moderation_approved: 'تأیید نظارت انسانی مطلب',
  post_moderation_rejected: 'رد نظارت انسانی مطلب',
  report_reviewed: 'رسیدگی به گزارش تخلف',
  report_dismissed: 'رد گزارش تخلف',
  coupon_created: 'ایجاد کد تخفیف',
  coupon_activated: 'فعال‌سازی کد تخفیف',
  coupon_deactivated: 'غیرفعال‌سازی کد تخفیف',
};

const REPORT_REASON_LABELS: Record<string, string> = {
  copyright: 'نقض حق نشر (کپی‌رایت)',
  forbidden_content: 'محتوای غیرمجاز',
  fraud: 'کلاهبرداری یا فریب',
  inappropriate_media: 'رسانه نامناسب',
  other: 'سایر موارد',
};

const MODERATION_CATEGORY_LABELS: Record<string, string> = {
  adult_explicit: 'محتوای مستهجن و بزرگسال',
  violence_illegal: 'خشونت یا غیرقانونی',
  gambling_fraud: 'شرط‌بندی و قمار',
  forbidden_commercial: 'دسته‌بندی ممنوعه',
  malicious_markup: 'کد یا فایل ناامن',
  spam_anomaly: 'هرزنامه یا نرخ غیرمجاز',
};

  const MODERATION_SOURCE_LABELS: Record<string, string> = {
  post_create: 'انتشار مطلب',
  creator_create: 'ثبت سازنده',
  creator_update: 'ویرایش سازنده',
  tier_upsert: 'سطح عضویت',
  upload: 'آپلود فایل',
};

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2449]/40 focus-visible:ring-offset-1';

function formatDateTimeFa(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function SuperAdminPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [username, setUsername] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string>('');

  // Login form state
  const [loginUser, setLoginUser] = useState('superadmin');
  const [loginPass, setLoginPass] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const userInputRef = useRef<HTMLInputElement>(null);
  const passInputRef = useRef<HTMLInputElement>(null);
  const totpInputRef = useRef<HTMLInputElement>(null);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [logSubTab, setLogSubTab] = useState<LogSubTab>('moderation');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Search & inline confirm state
  const [creatorSearch, setCreatorSearch] = useState('');
  const [postSearch, setPostSearch] = useState('');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // New coupon form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponDiscount, setNewCouponDiscount] = useState('20');
  const [newCouponMaxUses, setNewCouponMaxUses] = useState('100');
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  // Sync initial tab from URL query param
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (
      t === 'dashboard' ||
      t === 'review' ||
      t === 'creators' ||
      t === 'posts' ||
      t === 'coupons' ||
      t === 'security'
    ) {
      setTab(t);
    }
  }, []);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setConfirmKey(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    }
  };

  const loadOverview = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/overview', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setUsername(null);
        setCsrfToken('');
        setOverview(null);
        return;
      }
      if (!res.ok) {
        const d = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setStatusMsg({ type: 'err', text: d?.error || 'خطا در دریافت داده‌ها.' });
        return;
      }
      const data = (await res.json()) as AdminOverview;
      setOverview(data);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const checkSession = useCallback(async () => {
    setCheckingAuth(true);
    try {
      const res = await fetch('/api/admin/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as {
          username: string;
          csrfToken: string;
        };
        setUsername(data.username);
        setCsrfToken(data.csrfToken);
        await loadOverview();
      } else {
        setUsername(null);
        setCsrfToken('');
      }
    } finally {
      setCheckingAuth(false);
    }
  }, [loadOverview]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!loginUser.trim()) {
      setLoginError('نام کاربری را وارد کنید.');
      userInputRef.current?.focus();
      return;
    }
    if (!loginPass) {
      setLoginError('رمز عبور را وارد کنید.');
      passInputRef.current?.focus();
      return;
    }
    const cleanTotp = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanTotp)) {
      setLoginError('کد ۶ رقمی Authenticator را کامل وارد کنید.');
      totpInputRef.current?.focus();
      return;
    }

    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUser.trim(),
          password: loginPass,
          totpCode: cleanTotp,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        username?: string;
        csrfToken?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.username || !data.csrfToken) {
        setLoginError(data?.error || 'ورود ناموفق بود.');
        setTotpCode('');
        totpInputRef.current?.focus();
        return;
      }

      setLoginPass('');
      setTotpCode('');
      setUsername(data.username);
      setCsrfToken(data.csrfToken);
      await loadOverview();
    } catch {
      setLoginError('خطا در اتصال به سرور. دوباره تلاش کنید.');
    } finally {
      setLoggingIn(false);
    }
  };

  const adminMutate = async (
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body?: unknown
  ): Promise<{ ok: boolean; error?: string }> => {
    const headers: Record<string, string> = {
      'x-arj-csrf': csrfToken,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    if (res.status === 401) {
      setUsername(null);
      setCsrfToken('');
      setOverview(null);
      return { ok: false, error: 'نشست منقضی شد.' };
    }
    return { ok: res.ok, error: data?.error };
  };

  const handleLogout = async () => {
    setBusyKey('logout');
    try {
      await adminMutate('/api/admin/auth/logout', 'POST');
      setUsername(null);
      setCsrfToken('');
      setOverview(null);
      setStatusMsg(null);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRevokeAll = async () => {
    if (confirmKey !== 'revoke-all') {
      setConfirmKey('revoke-all');
      return;
    }
    setBusyKey('revoke-all');
    setConfirmKey(null);
    try {
      const r = await adminMutate('/api/admin/sessions/revoke-all', 'POST');
      if (r.ok) {
        setUsername(null);
        setCsrfToken('');
        setOverview(null);
      } else {
        setStatusMsg({ type: 'err', text: r.error || 'خطا در لغو نشست‌ها.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyCreator = async (
    id: string,
    verificationStatus: 'verified' | 'rejected'
  ) => {
    const key = `verify:${id}`;
    setBusyKey(key);
    try {
      const r = await adminMutate(`/api/admin/creators/${id}`, 'PATCH', {
        verificationStatus,
      });
      if (r.ok) {
        setStatusMsg({
          type: 'ok',
          text:
            verificationStatus === 'verified'
              ? 'احراز هویت سازنده تأیید شد.'
              : 'احراز هویت سازنده رد شد.',
        });
        await loadOverview();
      } else {
        setStatusMsg({
          type: 'err',
          text: r.error || 'خطا در بروزرسانی وضعیت احراز هویت.',
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleModeratePost = async (
    id: string,
    moderationStatus: 'approved' | 'rejected'
  ) => {
    const key = `modpost:${id}`;
    setBusyKey(key);
    try {
      const r = await adminMutate(`/api/admin/posts/${id}`, 'PATCH', {
        moderationStatus,
      });
      if (r.ok) {
        setStatusMsg({
          type: 'ok',
          text:
            moderationStatus === 'approved'
              ? 'مطلب پس از نظارت انسانی تأیید و منتشر شد.'
              : 'مطلب رد شد و برای عموم نمایش داده نمی‌شود.',
        });
        await loadOverview();
      } else {
        setStatusMsg({
          type: 'err',
          text: r.error || 'خطا در ثبت نتیجه نظارت.',
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateReport = async (
    id: string,
    status: 'reviewed' | 'dismissed'
  ) => {
    const key = `report:${id}`;
    setBusyKey(key);
    try {
      const r = await adminMutate(`/api/admin/reports/${id}`, 'PATCH', {
        status,
      });
      if (r.ok) {
        setStatusMsg({
          type: 'ok',
          text:
            status === 'reviewed'
              ? 'گزارش به‌عنوان رسیدگی‌شده ثبت شد.'
              : 'گزارش رد شد.',
        });
        await loadOverview();
      } else {
        setStatusMsg({
          type: 'err',
          text: r.error || 'خطا در بروزرسانی گزارش.',
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteCreator = async (id: string) => {
    const key = `creator:${id}`;
    if (confirmKey !== key) {
      setConfirmKey(key);
      return;
    }
    setBusyKey(key);
    setConfirmKey(null);
    try {
      const r = await adminMutate(`/api/admin/creators/${id}`, 'DELETE');
      if (r.ok) {
        setStatusMsg({ type: 'ok', text: 'سازنده حذف شد.' });
        await loadOverview();
      } else {
        setStatusMsg({ type: 'err', text: r.error || 'خطا در حذف سازنده.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePost = async (id: string) => {
    const key = `post:${id}`;
    if (confirmKey !== key) {
      setConfirmKey(key);
      return;
    }
    setBusyKey(key);
    setConfirmKey(null);
    try {
      const r = await adminMutate(`/api/admin/posts/${id}`, 'DELETE');
      if (r.ok) {
        setStatusMsg({ type: 'ok', text: 'مطلب حذف شد.' });
        await loadOverview();
      } else {
        setStatusMsg({ type: 'err', text: r.error || 'خطا در حذف مطلب.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleCoupon = async (id: string, nextActive: boolean) => {
    const key = `coupon:${id}`;
    setBusyKey(key);
    try {
      const r = await adminMutate(`/api/admin/coupons/${id}`, 'PATCH', {
        isActive: nextActive,
      });
      if (r.ok) {
        setStatusMsg({
          type: 'ok',
          text: nextActive ? 'کد تخفیف فعال شد.' : 'کد تخفیف غیرفعال شد.',
        });
        await loadOverview();
      } else {
        setStatusMsg({ type: 'err', text: r.error || 'خطا در بروزرسانی کد.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCoupon(true);
    setStatusMsg(null);
    try {
      const r = await adminMutate('/api/admin/coupons', 'POST', {
        code: newCouponCode.trim().toUpperCase(),
        discountPercent: Number(newCouponDiscount),
        maxUses: Number(newCouponMaxUses),
      });
      if (r.ok) {
        setNewCouponCode('');
        setStatusMsg({ type: 'ok', text: 'کد تخفیف ایجاد شد.' });
        await loadOverview();
      } else {
        setStatusMsg({ type: 'err', text: r.error || 'خطا در ایجاد کد.' });
      }
    } finally {
      setCreatingCoupon(false);
    }
  };

  const filteredCreators = useMemo(() => {
    if (!overview) return [];
    const q = creatorSearch.trim().toLowerCase();
    if (!q) return overview.creators;
    return overview.creators.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [overview, creatorSearch]);

  const filteredPosts = useMemo(() => {
    if (!overview) return [];
    const q = postSearch.trim().toLowerCase();
    if (!q) return overview.posts;
    return overview.posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.creator_title.toLowerCase().includes(q)
    );
  }, [overview, postSearch]);

  if (checkingAuth) {
    return (
      <main className="flex min-h-screen items-center justify-center overflow-x-hidden bg-[#f4f6fa] p-4">
        <div
          role="status"
          aria-live="polite"
          className="arj-card flex items-center gap-3 px-5 py-4 text-sm font-bold text-[#0f2449]"
        >
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>بررسی نشست امنیتی…</span>
        </div>
      </main>
    );
  }

  // Unauthenticated -> 2FA Authenticator Login Screen
  if (!username) {
    return (
      <main
        className="flex min-h-screen items-center justify-center overflow-x-hidden bg-[#f4f6fa] px-4 py-8"
        style={{
          paddingTop: 'max(32px, env(safe-area-inset-top))',
          paddingBottom: 'max(32px, env(safe-area-inset-bottom))',
        }}
      >
        <div className="arj-card arj-enter w-full max-w-md p-5 shadow-[0_14px_40px_rgba(15,36,73,0.08)] sm:p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0f2449] text-[#f9c34f]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-balance text-[18px] font-black text-[#0f2449]">
                پنل سوپرادمین ارج
              </h1>
              <span className="text-[12px] font-semibold text-[#6b7690]">
                ورود دومرحله‌ای با Authenticator
              </span>
            </div>
          </div>

          <form onSubmit={handleLogin} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="admin-username"
                className="mb-1.5 block text-[12px] font-bold text-[#0f2449]"
              >
                نام کاربری
              </label>
              <input
                ref={userInputRef}
                id="admin-username"
                name="username"
                type="text"
                dir="ltr"
                spellCheck={false}
                autoComplete="username"
                placeholder="superadmin…"
                required
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className={`arj-input text-left ${FOCUS_RING}`}
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-[12px] font-bold text-[#0f2449]"
              >
                رمز عبور
              </label>
              <div className="relative">
                <input
                  ref={passInputRef}
                  id="admin-password"
                  name="password"
                  type="password"
                  dir="ltr"
                  spellCheck={false}
                  autoComplete="current-password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  className={`arj-input pl-10 text-left ${FOCUS_RING}`}
                />
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6b7690]"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-totp"
                className="mb-1.5 block text-[12px] font-bold text-[#0f2449]"
              >
                کد ۶ رقمی Authenticator
              </label>
              <div className="relative">
                <input
                  ref={totpInputRef}
                  id="admin-totp"
                  name="totp"
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  spellCheck={false}
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456…"
                  required
                  value={totpCode}
                  onChange={(e) =>
                    setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  className={`arj-input pl-10 text-center font-mono text-[18px] tracking-[0.3em] tabular-nums ${FOCUS_RING}`}
                />
                <KeyRound
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6b7690]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-[#d64545]/25 bg-[#d64545]/8 px-3 py-2.5 text-[12.5px] font-bold text-[#d64545]"
              >
                <AlertTriangle
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 break-words">{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className={`arj-btn-primary w-full touch-manipulation text-[14px] ${FOCUS_RING}`}
            >
              {loggingIn ? 'در حال بررسی…' : 'ورود امن'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main
      className="min-h-screen overflow-x-hidden bg-[#f4f6fa]"
      style={{
        paddingBottom: 'max(48px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Mobile-Safe Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-[#e5e9f1] bg-white/95 backdrop-blur"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0f2449] text-[#f9c34f]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[14.5px] font-black text-[#0f2449] sm:text-[15.5px]">
                مدیریت ارج
              </h1>
              <span
                dir="ltr"
                translate="no"
                className="block truncate text-[11px] font-bold text-[#6b7690]"
              >
                @{username}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="بروزرسانی داده‌ها"
              onClick={() => void loadOverview()}
              disabled={loadingData}
              className={`arj-btn-secondary inline-flex h-[44px] min-w-[44px] touch-manipulation items-center justify-center gap-1.5 px-2.5 text-[12px] transition-colors hover:bg-[#e5e9f1] sm:px-3.5 ${FOCUS_RING}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">بروزرسانی</span>
            </button>
            <button
              type="button"
              aria-label="خروج از پنل ادمین"
              onClick={() => void handleLogout()}
              disabled={busyKey === 'logout'}
              className={`inline-flex h-[44px] min-w-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-[14px] border border-[#d64545]/25 bg-[#d64545]/8 px-2.5 text-[12px] font-bold text-[#d64545] transition-colors hover:bg-[#d64545]/15 active:scale-[0.97] sm:px-3.5 ${FOCUS_RING}`}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-4 px-3 pt-4 sm:space-y-5 sm:px-4 sm:pt-5">
        {statusMsg && (
          <div
            role="status"
            aria-live="polite"
            className={`arj-enter flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-[12.5px] font-bold sm:px-4 sm:text-[13px] ${
              statusMsg.type === 'ok'
                ? 'border-[#1e9e6a]/25 bg-[#1e9e6a]/10 text-[#1e9e6a]'
                : 'border-[#d64545]/25 bg-[#d64545]/10 text-[#d64545]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {statusMsg.type === 'ok' ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="min-w-0 break-words">{statusMsg.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className={`shrink-0 rounded-lg px-2 py-1 text-xs underline ${FOCUS_RING}`}
            >
              بستن
            </button>
          </div>
        )}

        {/* Mobile-Safe Horizontal Scrollable Navigation Tabs */}
        <nav aria-label="بخش‌های پنل مدیریت" className="-mx-3 px-3 sm:mx-0 sm:px-0">
          <div className="arj-seg flex gap-1.5 overflow-x-auto sm:grid sm:grid-cols-6 sm:overflow-visible">
            {(
              [
                ['dashboard', 'داشبورد'],
                [
                  'review',
                  `نظارت انسانی${
                    overview &&
                    overview.kpi.pendingReviewPosts +
                      overview.kpi.pendingCreators +
                      overview.kpi.openReports >
                      0
                      ? ` (${toPersianDigits(
                          overview.kpi.pendingReviewPosts +
                            overview.kpi.pendingCreators +
                            overview.kpi.openReports
                        )})`
                      : ''
                  }`,
                ],
                ['creators', 'سازندگان'],
                ['posts', 'مطالب'],
                ['coupons', 'کد تخفیف'],
                ['security', 'امنیت و لاگ'],
              ] as Array<[AdminTab, string]>
            ).map(([key, label]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => selectTab(key)}
                  className={`min-h-[44px] shrink-0 touch-manipulation whitespace-nowrap rounded-[12px] px-3.5 text-[12.5px] font-extrabold transition-colors sm:px-2 ${FOCUS_RING} ${
                    active
                      ? 'bg-[#0f2449] text-white shadow-sm'
                      : 'text-[#6b7690] hover:bg-white/60 hover:text-[#0f2449]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* DASHBOARD TAB */}
        {tab === 'dashboard' && overview && (
          <div className="arj-enter space-y-4 sm:space-y-5">
            <section
              aria-label="شاخص‌های کلیدی"
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4"
            >
              {[
                {
                  label: 'کاربران',
                  value: toPersianDigits(overview.kpi.users),
                  icon: Users,
                  tone: 'text-[#0f2449]',
                },
                {
                  label: 'سازندگان',
                  value: toPersianDigits(overview.kpi.creators),
                  icon: Sparkles,
                  tone: 'text-[#0f2449]',
                },
                {
                  label: 'مطالب',
                  value: toPersianDigits(overview.kpi.posts),
                  icon: FileText,
                  tone: 'text-[#0f2449]',
                },
                {
                  label: 'اشتراک فعال',
                  value: toPersianDigits(overview.kpi.activeSubscriptions),
                  icon: Ticket,
                  tone: 'text-[#0f2449]',
                },
                {
                  label: 'سفارش موفق',
                  value: toPersianDigits(overview.kpi.paidOrders),
                  icon: CheckCircle2,
                  tone: 'text-[#1e9e6a]',
                },
                {
                  label: 'درآمد خالص',
                  value: formatToman(overview.kpi.totalRevenueToman),
                  icon: TrendingUp,
                  tone: 'text-[#0f2449]',
                },
                {
                  label: 'مسدودشده ۲۴ساعت',
                  value: toPersianDigits(overview.kpi.blockedAttempts24h),
                  icon: ShieldAlert,
                  tone:
                    overview.kpi.blockedAttempts24h > 0
                      ? 'text-[#d64545]'
                      : 'text-[#1e9e6a]',
                },
                {
                  label: 'صف نظارت انسانی',
                  value: toPersianDigits(
                    overview.kpi.pendingReviewPosts +
                      overview.kpi.pendingCreators +
                      overview.kpi.openReports
                  ),
                  icon: Eye,
                  tone:
                    overview.kpi.pendingReviewPosts +
                      overview.kpi.pendingCreators +
                      overview.kpi.openReports >
                    0
                      ? 'text-[#d64545]'
                      : 'text-[#1e9e6a]',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="arj-card min-w-0 p-3.5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between gap-2 text-[#6b7690]">
                      <span className="truncate text-[11.5px] font-bold sm:text-[12px]">
                        {item.label}
                      </span>
                      <Icon
                        className={`h-4 w-4 shrink-0 ${item.tone}`}
                        aria-hidden="true"
                      />
                    </div>
                    <div
                      className={`truncate text-[17px] font-black tabular-nums sm:text-[20px] ${item.tone}`}
                    >
                      {item.value}
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="arj-card overflow-hidden">
              <div className="border-b border-[#e5e9f1] px-4 py-3">
                <h2 className="text-[14px] font-black text-[#0f2449]">
                  آخرین سفارش‌ها
                </h2>
              </div>
              <div className="divide-y divide-[#eef1f7]">
                {overview.orders.length === 0 ? (
                  <p className="p-5 text-center text-[13px] text-[#6b7690]">
                    سفارشی ثبت نشده است.
                  </p>
                ) : (
                  overview.orders.slice(0, 15).map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-col gap-1.5 px-4 py-3 text-[12.5px] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-extrabold text-[#0f2449]">
                          {o.creator_title}
                        </div>
                        <div className="truncate text-[11.5px] text-[#6b7690]">
                          {o.user_name || 'کاربر'} •{' '}
                          {o.target_type === 'tier'
                            ? 'اشتراک'
                            : o.target_type === 'post'
                              ? 'تک‌مطلب'
                              : 'حمایت'}
                          {o.coupon_code ? (
                            <span translate="no"> • کد {o.coupon_code}</span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:block sm:shrink-0 sm:text-left">
                        <div className="font-black tabular-nums text-[#0f2449]">
                          {formatToman(o.net_amount_toman)}
                        </div>
                        <div className="text-[11px] tabular-nums text-[#6b7690]">
                          {o.status === 'paid' ? 'پرداخت‌شده' : o.status} •{' '}
                          {formatDateTimeFa(o.created_at)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* HUMAN MODERATION REVIEW QUEUE TAB */}
        {tab === 'review' && overview && (
          <div className="arj-enter space-y-5">
            {/* 1. Pending Media / Posts Human Review */}
            <section className="arj-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#e5e9f1] px-4 py-3">
                <h2 className="flex items-center gap-2 text-[14px] font-black text-[#0f2449]">
                  <Eye className="h-4 w-4 text-[#0f2449]" aria-hidden="true" />
                  <span>
                    صف نظارت انسانی رسانه‌ها و مطالب (
                    {toPersianDigits(
                      overview.posts.filter(
                        (p) => p.moderation_status === 'pending_review'
                      ).length
                    )}
                    )
                  </span>
                </h2>
              </div>
              <div className="divide-y divide-[#eef1f7]">
                {overview.posts.filter(
                  (p) => p.moderation_status === 'pending_review'
                ).length === 0 ? (
                  <p className="p-5 text-center text-[13px] text-[#6b7690]">
                    مطلبی در انتظار بررسی انسانی رسانه نیست.
                  </p>
                ) : (
                  overview.posts
                    .filter((p) => p.moderation_status === 'pending_review')
                    .map((p) => {
                      const key = `modpost:${p.id}`;
                      return (
                        <div key={p.id} className="space-y-3 px-4 py-4">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="font-black text-[#0f2449]">
                                {p.title}
                              </div>
                              <div className="mt-1 text-[12px] text-[#6b7690]">
                                {p.creator_title} •{' '}
                                {getPostCategoryLabel(p.content_category)} •{' '}
                                {formatDateTimeFa(p.created_at)}
                              </div>
                            </div>
                            <div className="flex shrink-0 gap-2">
                              <button
                                type="button"
                                disabled={busyKey === key}
                                onClick={() =>
                                  void handleModeratePost(p.id, 'approved')
                                }
                                className={`inline-flex h-[40px] items-center gap-1.5 rounded-[12px] bg-[#1e9e6a] px-3.5 text-[12px] font-extrabold text-white transition-opacity hover:opacity-90 ${FOCUS_RING}`}
                              >
                                <CheckCircle2
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>تأیید انتشار</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === key}
                                onClick={() =>
                                  void handleModeratePost(p.id, 'rejected')
                                }
                                className={`inline-flex h-[40px] items-center gap-1.5 rounded-[12px] border border-[#d64545]/30 bg-[#d64545]/10 px-3.5 text-[12px] font-extrabold text-[#d64545] transition-colors hover:bg-[#d64545]/18 ${FOCUS_RING}`}
                              >
                                <XCircle
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>رد مطلب</span>
                              </button>
                            </div>
                          </div>

                          {/* Media preview strip for human reviewer */}
                          <div className="flex flex-wrap items-center gap-2">
                            {p.cover_image_url && (
                              <a
                                href={p.cover_image_url}
                                target="_blank"
                                rel="noreferrer"
                                className="group relative overflow-hidden rounded-xl border border-[#e5e9f1]"
                              >
                                <img
                                  src={p.cover_image_url}
                                  alt="تصویر شاخص"
                                  className="h-20 w-28 object-cover"
                                />
                                <span className="absolute right-1 bottom-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  کاور
                                </span>
                              </a>
                            )}
                            {p.media_images.map((imgUrl, idx) => (
                              <a
                                key={`${p.id}-img-${idx}`}
                                href={imgUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="overflow-hidden rounded-xl border border-[#e5e9f1]"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`گالری ${idx + 1}`}
                                  className="h-20 w-24 object-cover"
                                />
                              </a>
                            ))}
                            {p.video_url && (
                              <a
                                href={p.video_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#eef1f7] px-3 text-[12px] font-bold text-[#0f2449] hover:bg-[#e5e9f1]"
                              >
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>بررسی ویدیو</span>
                              </a>
                            )}
                            {p.attachment_url && (
                              <a
                                href={p.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#fff4d9] px-3 text-[12px] font-bold text-[#0f2449] hover:opacity-90"
                              >
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>
                                  بررسی پیوست (
                                  {p.attachment_name || 'فایل'})
                                </span>
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </section>

            {/* 2. Seller KYC Verification Queue */}
            <section className="arj-card overflow-hidden">
              <div className="border-b border-[#e5e9f1] px-4 py-3">
                <h2 className="flex items-center gap-2 text-[14px] font-black text-[#0f2449]">
                  <BadgeCheck
                    className="h-4 w-4 text-[#0f2449]"
                    aria-hidden="true"
                  />
                  <span>
                    صف احراز هویت فروشندگان (
                    {toPersianDigits(
                      overview.creators.filter(
                        (c) => c.verification_status === 'pending'
                      ).length
                    )}
                    )
                  </span>
                </h2>
              </div>
              <div className="divide-y divide-[#eef1f7]">
                {overview.creators.filter(
                  (c) => c.verification_status === 'pending'
                ).length === 0 ? (
                  <p className="p-5 text-center text-[13px] text-[#6b7690]">
                    درخواست احراز هویت جدیدی در صف نیست.
                  </p>
                ) : (
                  overview.creators
                    .filter((c) => c.verification_status === 'pending')
                    .map((c) => {
                      const key = `verify:${c.id}`;
                      return (
                        <div
                          key={c.id}
                          className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-black text-[#0f2449]">
                              {c.title}
                            </div>
                            <div className="mt-1 text-[12px] text-[#6b7690]">
                              <span translate="no">/{c.slug}</span> •{' '}
                              {c.category} •{' '}
                              <a
                                href={c.eitaa_channel_url}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                مشاهده کانال
                              </a>
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              disabled={busyKey === key}
                              onClick={() =>
                                void handleVerifyCreator(c.id, 'verified')
                              }
                              className={`inline-flex h-[40px] items-center gap-1.5 rounded-[12px] bg-[#1e9e6a] px-3.5 text-[12px] font-extrabold text-white ${FOCUS_RING}`}
                            >
                              <CheckCircle2
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                              <span>تأیید هویت</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === key}
                              onClick={() =>
                                void handleVerifyCreator(c.id, 'rejected')
                              }
                              className={`inline-flex h-[40px] items-center gap-1.5 rounded-[12px] border border-[#d64545]/30 bg-[#d64545]/10 px-3.5 text-[12px] font-extrabold text-[#d64545] ${FOCUS_RING}`}
                            >
                              <XCircle
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                              <span>رد</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </section>

            {/* 3. User Violation Reports Queue */}
            <section className="arj-card overflow-hidden">
              <div className="border-b border-[#e5e9f1] px-4 py-3">
                <h2 className="flex items-center gap-2 text-[14px] font-black text-[#0f2449]">
                  <Flag
                    className="h-4 w-4 text-[#d64545]"
                    aria-hidden="true"
                  />
                  <span>
                    گزارش‌های تخلف کاربران (
                    {toPersianDigits(overview.reports.length)})
                  </span>
                </h2>
              </div>
              <div className="divide-y divide-[#eef1f7]">
                {overview.reports.length === 0 ? (
                  <p className="p-5 text-center text-[13px] text-[#6b7690]">
                    گزارش تخلفی ثبت نشده است.
                  </p>
                ) : (
                  overview.reports.map((rep) => {
                    const key = `report:${rep.id}`;
                    return (
                      <div
                        key={rep.id}
                        className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-lg bg-[#d64545]/12 px-2 py-0.5 text-[11px] font-extrabold text-[#d64545]">
                              {REPORT_REASON_LABELS[rep.reason] || rep.reason}
                            </span>
                            <span className="rounded-lg bg-[#eef1f7] px-2 py-0.5 text-[11px] font-bold text-[#6b7690]">
                              {rep.target_type === 'post' ? 'مطلب' : 'سازنده'}
                            </span>
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                                rep.status === 'open'
                                  ? 'bg-[#fff4d9] text-[#8a5a00]'
                                  : rep.status === 'reviewed'
                                    ? 'bg-[#1e9e6a]/12 text-[#1e9e6a]'
                                    : 'bg-[#eef1f7] text-[#6b7690]'
                              }`}
                            >
                              {rep.status === 'open'
                                ? 'باز'
                                : rep.status === 'reviewed'
                                  ? 'رسیدگی‌شده'
                                  : 'ردشده'}
                            </span>
                          </div>
                          {rep.details && (
                            <p className="text-[12.5px] text-[#0f2449]">
                              {rep.details}
                            </p>
                          )}
                          <div className="text-[11px] tabular-nums text-[#6b7690]">
                            شناسه هدف:{' '}
                            <span dir="ltr" className="font-mono">
                              {rep.target_id}
                            </span>{' '}
                            • {formatDateTimeFa(rep.created_at)}
                          </div>
                        </div>

                        {rep.status === 'open' && (
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              disabled={busyKey === key}
                              onClick={() =>
                                void handleUpdateReport(rep.id, 'reviewed')
                              }
                              className={`inline-flex h-[40px] items-center gap-1.5 rounded-[12px] bg-[#1e9e6a] px-3 text-[12px] font-extrabold text-white ${FOCUS_RING}`}
                            >
                              <span>بررسی شد</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === key}
                              onClick={() =>
                                void handleUpdateReport(rep.id, 'dismissed')
                              }
                              className={`arj-btn-secondary h-[40px] px-3 text-[12px] ${FOCUS_RING}`}
                            >
                              رد گزارش
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}

        {/* CREATORS TAB */}
        {tab === 'creators' && overview && (
          <section className="arj-enter space-y-3">
            <div className="relative">
              <label htmlFor="admin-creator-search" className="sr-only">
                جستجوی سازنده
              </label>
              <input
                id="admin-creator-search"
                name="creatorSearch"
                type="search"
                autoComplete="off"
                value={creatorSearch}
                onChange={(e) => setCreatorSearch(e.target.value)}
                placeholder="جستجوی سازنده…"
                className={`arj-input pr-10 ${FOCUS_RING}`}
              />
              <Search
                className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#6b7690]"
                aria-hidden="true"
              />
            </div>

            <div className="arj-card divide-y divide-[#eef1f7] overflow-hidden">
              {filteredCreators.length === 0 ? (
                <p className="p-6 text-center text-[13px] text-[#6b7690]">
                  سازنده‌ای پیدا نشد.
                </p>
              ) : (
                filteredCreators.map((c) => {
                  const key = `creator:${c.id}`;
                  const confirming = confirmKey === key;
                  return (
                    <div
                      key={c.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-words font-black text-[#0f2449]">
                            {c.title}
                          </span>
                          <span className="shrink-0 rounded-lg bg-[#eef1f7] px-2 py-0.5 text-[11px] font-bold text-[#6b7690]">
                            {c.category}
                          </span>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                              c.verification_status === 'verified'
                                ? 'bg-[#1e9e6a]/12 text-[#1e9e6a]'
                                : c.verification_status === 'rejected'
                                  ? 'bg-[#d64545]/12 text-[#d64545]'
                                  : 'bg-[#fff4d9] text-[#8a5a00]'
                            }`}
                          >
                            {c.verification_status === 'verified'
                              ? 'احرازشده'
                              : c.verification_status === 'rejected'
                                ? 'ردشده'
                                : 'در انتظار احراز'}
                          </span>
                        </div>
                        <div className="mt-1 truncate text-[12px] tabular-nums text-[#6b7690]">
                          <span translate="no">/{c.slug}</span> •{' '}
                          {toPersianDigits(c.posts_count)} مطلب •{' '}
                          {toPersianDigits(c.active_subs_count)} حامی فعال
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 sm:shrink-0 sm:items-center">
                        {c.verification_status !== 'verified' && (
                          <button
                            type="button"
                            disabled={busyKey === `verify:${c.id}`}
                            onClick={() =>
                              void handleVerifyCreator(c.id, 'verified')
                            }
                            className={`inline-flex h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-[14px] bg-[#1e9e6a] px-3 text-[12px] font-bold text-white transition-opacity hover:opacity-90 ${FOCUS_RING}`}
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>تأیید</span>
                          </button>
                        )}
                        <Link
                          href={`/c/${c.slug}`}
                          target="_blank"
                          className={`arj-btn-secondary inline-flex h-[44px] touch-manipulation items-center justify-center gap-1.5 px-3 text-[12px] transition-colors hover:bg-[#e5e9f1] ${FOCUS_RING}`}
                        >
                          <ExternalLink
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>مشاهده</span>
                        </Link>
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => void handleDeleteCreator(c.id)}
                          className={`inline-flex h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-[14px] px-3 text-[12px] font-bold transition-colors ${FOCUS_RING} ${
                            confirming
                              ? 'bg-[#d64545] text-white hover:bg-[#b93838]'
                              : 'border border-[#d64545]/25 bg-[#d64545]/8 text-[#d64545] hover:bg-[#d64545]/15'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{confirming ? 'تأیید حذف' : 'حذف'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* POSTS TAB */}
        {tab === 'posts' && overview && (
          <section className="arj-enter space-y-3">
            <div className="relative">
              <label htmlFor="admin-post-search" className="sr-only">
                جستجوی مطلب
              </label>
              <input
                id="admin-post-search"
                name="postSearch"
                type="search"
                autoComplete="off"
                value={postSearch}
                onChange={(e) => setPostSearch(e.target.value)}
                placeholder="جستجوی مطلب یا سازنده…"
                className={`arj-input pr-10 ${FOCUS_RING}`}
              />
              <Search
                className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#6b7690]"
                aria-hidden="true"
              />
            </div>

            <div className="arj-card divide-y divide-[#eef1f7] overflow-hidden">
              {filteredPosts.length === 0 ? (
                <p className="p-6 text-center text-[13px] text-[#6b7690]">
                  مطلبی پیدا نشد.
                </p>
              ) : (
                filteredPosts.map((p) => {
                  const key = `post:${p.id}`;
                  const confirming = confirmKey === key;
                  const catLabel = getPostCategoryLabel(p.content_category);
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-words font-black text-[#0f2449]">
                            {p.title}
                          </span>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                              p.moderation_status === 'approved'
                                ? 'bg-[#1e9e6a]/12 text-[#1e9e6a]'
                                : p.moderation_status === 'rejected'
                                  ? 'bg-[#d64545]/12 text-[#d64545]'
                                  : 'bg-[#fff4d9] text-[#8a5a00]'
                            }`}
                          >
                            {p.moderation_status === 'approved'
                              ? 'تأییدشده'
                              : p.moderation_status === 'rejected'
                                ? 'ردشده'
                                : 'در انتظار نظارت'}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] tabular-nums text-[#6b7690]">
                          <span>{p.creator_title}</span>
                          <span aria-hidden="true">•</span>
                          <span>{catLabel}</span>
                          <span aria-hidden="true">•</span>
                          <span>
                            {p.access_type === 'free'
                              ? 'رایگان'
                              : p.access_type === 'tier'
                                ? 'اشتراکی'
                                : 'تک‌فروش'}
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>{toPersianDigits(p.likes_count)} پسند</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 sm:shrink-0 sm:items-center">
                        {p.moderation_status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busyKey === `modpost:${p.id}`}
                            onClick={() =>
                              void handleModeratePost(p.id, 'approved')
                            }
                            className={`inline-flex h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-[14px] bg-[#1e9e6a] px-3 text-[12px] font-bold text-white transition-opacity hover:opacity-90 ${FOCUS_RING}`}
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>تأیید</span>
                          </button>
                        )}
                        <Link
                          href={`/p/${p.id}`}
                          target="_blank"
                          className={`arj-btn-secondary inline-flex h-[44px] touch-manipulation items-center justify-center gap-1.5 px-3 text-[12px] transition-colors hover:bg-[#e5e9f1] ${FOCUS_RING}`}
                        >
                          <ExternalLink
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>نمایش</span>
                        </Link>
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => void handleDeletePost(p.id)}
                          className={`inline-flex h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-[14px] px-3 text-[12px] font-bold transition-colors ${FOCUS_RING} ${
                            confirming
                              ? 'bg-[#d64545] text-white hover:bg-[#b93838]'
                              : 'border border-[#d64545]/25 bg-[#d64545]/8 text-[#d64545] hover:bg-[#d64545]/15'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{confirming ? 'تأیید حذف' : 'حذف'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* COUPONS TAB */}
        {tab === 'coupons' && overview && (
          <div className="arj-enter space-y-4">
            <form
              onSubmit={handleCreateCoupon}
              className="arj-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-4 sm:items-end"
            >
              <div>
                <label
                  htmlFor="coupon-code"
                  className="mb-1 block text-[11.5px] font-bold text-[#0f2449]"
                >
                  کد تخفیف
                </label>
                <input
                  id="coupon-code"
                  name="code"
                  type="text"
                  dir="ltr"
                  spellCheck={false}
                  autoComplete="off"
                  required
                  placeholder="CODE50…"
                  value={newCouponCode}
                  onChange={(e) =>
                    setNewCouponCode(e.target.value.toUpperCase())
                  }
                  className={`arj-input text-left font-mono ${FOCUS_RING}`}
                />
              </div>
              <div>
                <label
                  htmlFor="coupon-discount"
                  className="mb-1 block text-[11.5px] font-bold text-[#0f2449]"
                >
                  درصد تخفیف
                </label>
                <input
                  id="coupon-discount"
                  name="discountPercent"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100}
                  required
                  value={newCouponDiscount}
                  onChange={(e) => setNewCouponDiscount(e.target.value)}
                  className={`arj-input tabular-nums ${FOCUS_RING}`}
                />
              </div>
              <div>
                <label
                  htmlFor="coupon-max-uses"
                  className="mb-1 block text-[11.5px] font-bold text-[#0f2449]"
                >
                  سقف مصرف
                </label>
                <input
                  id="coupon-max-uses"
                  name="maxUses"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  required
                  value={newCouponMaxUses}
                  onChange={(e) => setNewCouponMaxUses(e.target.value)}
                  className={`arj-input tabular-nums ${FOCUS_RING}`}
                />
              </div>
              <button
                type="submit"
                disabled={creatingCoupon}
                className={`arj-btn-gold inline-flex h-[44px] w-full touch-manipulation items-center justify-center gap-1.5 px-4 text-[13px] ${FOCUS_RING}`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{creatingCoupon ? 'ثبت…' : 'ایجاد کد'}</span>
              </button>
            </form>

            <div className="arj-card divide-y divide-[#eef1f7] overflow-hidden">
              {overview.coupons.map((cp) => {
                const key = `coupon:${cp.id}`;
                return (
                  <div
                    key={cp.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          translate="no"
                          className="font-mono text-[14px] font-black text-[#0f2449]"
                        >
                          {cp.code}
                        </span>
                        <span className="rounded-lg bg-[#fff4d9] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#0f2449]">
                          {toPersianDigits(cp.discount_percent)}٪
                        </span>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                            cp.is_active
                              ? 'bg-[#1e9e6a]/12 text-[#1e9e6a]'
                              : 'bg-[#eef1f7] text-[#6b7690]'
                          }`}
                        >
                          {cp.is_active ? 'فعال' : 'غیرفعال'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11.5px] tabular-nums text-[#6b7690]">
                        مصرف: {toPersianDigits(cp.used_count)} از{' '}
                        {toPersianDigits(cp.max_uses)}
                        {cp.creator_title ? ` • ${cp.creator_title}` : ' • سراسری'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() =>
                        void handleToggleCoupon(cp.id, !cp.is_active)
                      }
                      className={`arj-btn-secondary h-[44px] w-full touch-manipulation px-4 text-[12px] transition-colors hover:bg-[#e5e9f1] sm:w-auto ${FOCUS_RING}`}
                    >
                      {cp.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SECURITY & AUDIT LOGS TAB */}
        {tab === 'security' && overview && (
          <div className="arj-enter space-y-4">
            <div className="arj-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="font-extrabold text-[#0f2449]">
                لغو اضطراری تمام نشست‌های فعال سوپرادمین
              </div>
              <button
                type="button"
                disabled={busyKey === 'revoke-all'}
                onClick={() => void handleRevokeAll()}
                className={`inline-flex h-[44px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-[14px] px-4 text-[12.5px] font-extrabold transition-colors sm:w-auto ${FOCUS_RING} ${
                  confirmKey === 'revoke-all'
                    ? 'bg-[#d64545] text-white hover:bg-[#b93838]'
                    : 'border border-[#d64545]/30 bg-[#d64545]/10 text-[#d64545] hover:bg-[#d64545]/18'
                }`}
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>
                  {confirmKey === 'revoke-all'
                    ? 'تأیید لغو همه نشست‌ها'
                    : 'لغو همه نشست‌ها'}
                </span>
              </button>
            </div>

            {/* Log Stream Sub-Tabs */}
            <div className="arj-seg grid grid-cols-3 gap-1">
              {(
                [
                  [
                    'moderation',
                    `امنیت محتوا (${toPersianDigits(overview.moderationLogs.length)})`,
                  ],
                  [
                    'audit',
                    `لاگ ادمین (${toPersianDigits(overview.auditLogs.length)})`,
                  ],
                  [
                    'logins',
                    `ورودها (${toPersianDigits(overview.loginAttempts.length)})`,
                  ],
                ] as Array<[LogSubTab, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLogSubTab(key)}
                  className={`min-h-[40px] touch-manipulation rounded-[12px] px-2 text-[11.5px] font-extrabold tabular-nums transition-colors sm:text-[12.5px] ${FOCUS_RING} ${
                    logSubTab === key
                      ? 'bg-[#0f2449] text-white'
                      : 'text-[#6b7690] hover:text-[#0f2449]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Moderation Logs */}
            {logSubTab === 'moderation' && (
              <div className="arj-card overflow-hidden">
                <div className="border-b border-[#e5e9f1] px-4 py-3">
                  <h2 className="text-[14px] font-black text-[#0f2449]">
                    تلاش‌های مسدودشده محتوایی
                  </h2>
                </div>
                <div className="divide-y divide-[#eef1f7]">
                  {overview.moderationLogs.length === 0 ? (
                    <p className="p-5 text-center text-[13px] text-[#6b7690]">
                      مورد غیرمجازی ثبت نشده است.
                    </p>
                  ) : (
                    overview.moderationLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col gap-1.5 px-4 py-3 text-[12px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                                log.severity === 'high'
                                  ? 'bg-[#d64545]/12 text-[#d64545]'
                                  : 'bg-[#fff4d9] text-[#0f2449]'
                              }`}
                            >
                              {MODERATION_CATEGORY_LABELS[
                                log.matched_category
                              ] || log.matched_category}
                            </span>
                            <span className="rounded-lg bg-[#eef1f7] px-2 py-0.5 text-[11px] font-bold text-[#6b7690]">
                              {MODERATION_SOURCE_LABELS[log.source] ||
                                log.source}
                            </span>
                          </div>
                          <span className="text-[11px] tabular-nums text-[#6b7690]">
                            {formatDateTimeFa(log.created_at)}
                          </span>
                        </div>
                        {log.excerpt && (
                          <p className="line-clamp-2 break-words text-[12px] text-[#0f2449]">
                            {log.excerpt}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#6b7690]">
                          <span>{log.user_name || 'کاربر'}</span>
                          <span aria-hidden="true">•</span>
                          <span
                            dir="ltr"
                            translate="no"
                            className="font-mono tabular-nums"
                          >
                            {log.ip_address || '-'}
                          </span>
                          <span aria-hidden="true">•</span>
                          <span dir="ltr" translate="no" className="font-mono">
                            {log.reason_code}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Admin Audit Logs */}
            {logSubTab === 'audit' && (
              <div className="arj-card overflow-hidden">
                <div className="border-b border-[#e5e9f1] px-4 py-3">
                  <h2 className="text-[14px] font-black text-[#0f2449]">
                    لاگ عملیات سوپرادمین
                  </h2>
                </div>
                <div className="divide-y divide-[#eef1f7]">
                  {overview.auditLogs.length === 0 ? (
                    <p className="p-5 text-center text-[13px] text-[#6b7690]">
                      لاگی ثبت نشده است.
                    </p>
                  ) : (
                    overview.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col gap-1 px-4 py-3 text-[12px] sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <span className="font-extrabold text-[#0f2449]">
                            {AUDIT_LABELS[log.action] || log.action}
                          </span>
                          <span className="mx-1.5 text-[#6b7690]">•</span>
                          <span
                            dir="ltr"
                            translate="no"
                            className="font-mono text-[#6b7690]"
                          >
                            {log.actor}
                          </span>
                          {log.target_type && (
                            <span className="mr-1.5 text-[#6b7690]">
                              ({log.target_type})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] tabular-nums text-[#6b7690] sm:shrink-0">
                          <span dir="ltr" translate="no" className="font-mono">
                            {log.ip_address || '-'}
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>{formatDateTimeFa(log.created_at)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Admin Login Attempts */}
            {logSubTab === 'logins' && (
              <div className="arj-card overflow-hidden">
                <div className="border-b border-[#e5e9f1] px-4 py-3">
                  <h2 className="text-[14px] font-black text-[#0f2449]">
                    تلاش‌های ورود به پنل ادمین
                  </h2>
                </div>
                <div className="divide-y divide-[#eef1f7]">
                  {overview.loginAttempts.length === 0 ? (
                    <p className="p-5 text-center text-[13px] text-[#6b7690]">
                      تلاشی ثبت نشده است.
                    </p>
                  ) : (
                    overview.loginAttempts.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-1 px-4 py-3 text-[12px] sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                              item.succeeded
                                ? 'bg-[#1e9e6a]/12 text-[#1e9e6a]'
                                : 'bg-[#d64545]/12 text-[#d64545]'
                            }`}
                          >
                            {item.succeeded ? 'موفق' : 'ناموفق'}
                          </span>
                          <span
                            dir="ltr"
                            translate="no"
                            className="font-mono font-bold text-[#0f2449]"
                          >
                            {item.username || '-'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] tabular-nums text-[#6b7690]">
                          <span dir="ltr" translate="no" className="font-mono">
                            {item.ip_address}
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>{formatDateTimeFa(item.created_at)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
