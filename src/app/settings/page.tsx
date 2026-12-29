'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Bell, RotateCcw, Shield, Trash2 } from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import {
  safeClose,
  safeHaptic,
  safeHideMainButton,
  safeSetBackButton,
  safeShowAlert,
  safeShowConfirm,
} from '@/lib/eitaa';
import { formatPersianDate, toPersianDigits } from '@/lib/format';

interface SubRow {
  id: string;
  creator_slug: string;
  creator_title: string;
  tier_title: string;
  expires_at: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, setUser, authStatus, isDemo, apiFetch, getCached } = useAppContext();

  const cachedSubs = getCached<{ mySubscriptions: SubRow[] }>('/api/explore')
    ?.mySubscriptions;
  const [subs, setSubs] = useState<SubRow[]>(cachedSubs || []);
  const [savingNotif, setSavingNotif] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    safeHideMainButton();
    const cleanup = safeSetBackButton(true, () => router.push('/'));
    return cleanup;
  }, [router]);

  const loadSubs = useCallback(async () => {
    const res = await apiFetch<{ mySubscriptions: SubRow[] }>('/api/explore');
    if (res.ok && res.data) {
      setSubs(res.data.mySubscriptions);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadSubs();
    }
  }, [authStatus, loadSubs]);

  const handleToggleNotifications = async () => {
    if (!user || savingNotif) return;
    const nextValue = !user.notifications_enabled;
    setSavingNotif(true);
    safeHaptic('selection');

    const res = await apiFetch<{ notifications_enabled: boolean }>(
      '/api/me/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({ notifications_enabled: nextValue }),
      }
    );

    setSavingNotif(false);

    if (res.ok && res.data) {
      setUser((prev) =>
        prev
          ? { ...prev, notifications_enabled: res.data!.notifications_enabled }
          : prev
      );
      safeHaptic('success');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در ذخیره تنظیمات.');
    }
  };

  const handleDemoReset = async () => {
    if (resetting) return;
    const confirmed = await safeShowConfirm(
      'تمام اشتراک‌ها و سفارش‌های آزمایشی شما پاک می‌شوند. ادامه می‌دهید؟'
    );
    if (!confirmed) return;

    setResetting(true);
    const res = await apiFetch<{ ok: boolean }>('/api/demo/reset', {
      method: 'POST',
    });
    setResetting(false);

    if (res.ok) {
      setSubs([]);
      safeHaptic('success');
      void safeShowAlert('داده‌های دمو بازنشانی شد.');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در بازنشانی داده‌ها.');
    }
  };

  const handleDeleteAccount = async () => {
    if (deletingAccount) return;
    const confirmed = await safeShowConfirm(
      'حساب کاربری، اشتراک‌ها، سفارش‌ها و صفحه سازنده شما به‌طور کامل و برگشت‌ناپذیر حذف خواهد شد. آیا مطمئن هستید؟'
    );
    if (!confirmed) return;

    setDeletingAccount(true);
    const res = await apiFetch<{ ok: boolean }>('/api/me/account', {
      method: 'DELETE',
    });
    setDeletingAccount(false);

    if (res.ok) {
      safeHaptic('success');
      await safeShowAlert('حساب کاربری و داده‌های شما با موفقیت حذف شد.');
      safeClose();
      router.push('/');
    } else {
      safeHaptic('error');
      void safeShowAlert(res.error || 'خطا در حذف حساب کاربری.');
    }
  };

  const displayName =
    [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'کاربر ارج';

  return (
    <main className="mx-auto max-w-lg space-y-3.5 px-4 pb-28 arj-safe-top">
      {/* TopBar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.push('/')}
          aria-label="بازگشت"
          className="arj-iconbtn"
        >
          <ArrowRight aria-hidden="true" className="h-5 w-5" />
        </button>
        <h1 className="text-[18px] font-black text-[#0f2449]">تنظیمات</h1>
        <div className="w-11" />
      </div>

      {/* Navy User Profile Card (SettingsPage exact design) */}
      {user && (
        <section className="relative flex items-center gap-3 overflow-hidden rounded-[22px] bg-[#0f2449] p-[18px] text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 -left-5 h-[120px] w-[120px] rounded-full bg-[#f9c34f]/12"
          />
          <div className="relative flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-[18px] bg-[#f9c34f] text-[22px] font-black text-[#0f2449]">
            {displayName.slice(0, 1)}
          </div>
          <div className="relative min-w-0 flex-1">
            <div className="truncate text-[18px] font-black">{displayName}</div>
            <div className="tabular-nums mt-0.5 text-[12.5px] text-[#b9c5dd]">
              شناسه کاربر: {toPersianDigits(user.eitaa_user_id)}
            </div>
          </div>
        </section>
      )}

      {/* Notifications Card with Soft-Gold Bell & Toggle */}
      <section className="arj-card flex items-center gap-3 p-4">
        <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-[#fff4d9] text-[#0f2449]">
          <Bell aria-hidden="true" className="h-5 w-5" />
        </div>
        <b className="flex-1 text-[14px] font-extrabold text-[var(--arj-navy)]">
          دریافت اعلان مطالب جدید
        </b>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(user?.notifications_enabled)}
          disabled={savingNotif || !user}
          onClick={() => void handleToggleNotifications()}
          className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-[3px] transition-colors ${
            user?.notifications_enabled ? 'bg-[#0f2449]' : 'bg-[#d4dae6]'
          }`}
        >
          <span
            className={`h-[22px] w-[22px] rounded-full transition-transform ${
              user?.notifications_enabled
                ? '-translate-x-5 bg-[#f9c34f]'
                : 'translate-x-0 bg-white'
            }`}
          />
        </button>
      </section>

      {/* Active Subscriptions Card */}
      <section className="arj-card p-4">
        <b className="block text-[14px] font-extrabold text-[#0f2449]">
          اشتراک‌های فعال
        </b>
        {subs.length === 0 ? (
          <p className="mt-2.5 text-[12.5px] text-[#6b7690]">
            اشتراک فعالی ثبت نشده است.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {subs.map((s, i) => (
              <Link
                key={s.id}
                href={`/c/${s.creator_slug}`}
                className="flex items-center gap-2.5"
              >
                <div
                  className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] text-sm font-black ${
                    i % 2 === 0
                      ? 'bg-[#0f2449] text-[#f9c34f]'
                      : 'bg-[#1c3a6e] text-white'
                  }`}
                >
                  {s.creator_title.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-bold text-[#0f2449]">
                    {s.creator_title}
                  </div>
                  <div className="text-[11.5px] text-[#6b7690]">{s.tier_title}</div>
                </div>
                <span className="shrink-0 text-[12px] text-[#6b7690]">
                  تا {formatPersianDate(s.expires_at)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Rules & Privacy Card */}
      <section className="arj-card flex items-start gap-3 p-4">
        <Shield aria-hidden="true" className="mt-0.5 h-[22px] w-[22px] shrink-0 text-[#0f2449]" />
        <div>
          <b className="block text-[14px] font-extrabold text-[#0f2449]">
            قوانین و حریم خصوصی
          </b>
          <p className="mt-1 text-[12.5px] leading-[1.9] text-[#6b7690]">
            ارج هیچ اطلاعات بانکی از شما ذخیره نمی‌کند و ارتباط مستقیم با سازنده
            تنها از طریق کانال انجام می‌شود.
          </p>
        </div>
      </section>

      {/* Outlined Red Demo Reset Button — strictly visible in Demo mode only */}
      {isDemo && (
        <button
          type="button"
          disabled={resetting}
          onClick={() => void handleDemoReset()}
          className="arj-touch inline-flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--arj-card-bg)] text-[14px] font-extrabold text-[#d64545] shadow-[inset_0_0_0_1.5px_var(--arj-line)] transition-colors hover:bg-[#fce9e9]/40 active:scale-[0.98]"
          style={{ minHeight: '50px' }}
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          <span>{resetting ? 'در حال بازنشانی…' : 'بازنشانی داده‌های دمو'}</span>
        </button>
      )}

      {/* Delete Account & Data (Clause 6 Privacy Compliance) */}
      <button
        type="button"
        disabled={deletingAccount || !user}
        onClick={() => void handleDeleteAccount()}
        className="arj-touch inline-flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--arj-card-bg)] text-[14px] font-extrabold text-[#d64545] shadow-[inset_0_0_0_1.5px_var(--arj-line)] transition-colors hover:bg-[#fce9e9]/40 active:scale-[0.98]"
        style={{ minHeight: '50px' }}
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" />
        <span>
          {deletingAccount ? 'در حال حذف حساب…' : 'حذف حساب کاربری و داده‌ها'}
        </span>
      </button>
    </main>
  );
}
