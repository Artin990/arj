'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ArrowLeft,
  Tag,
  Check,
  Info,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { useAppContext } from '@/components/AppShell';
import { SupporterCard, SupporterCardData } from '@/components/SupporterCard';
import { EmptyState } from '@/components/EmptyState';
import {
  safeHaptic,
  safeHideMainButton,
  safeOpenLink,
  safeSetBackButton,
  safeShowAlert,
} from '@/lib/eitaa';
import { formatToman, toPersianDigits } from '@/lib/format';

interface CheckoutItemInfo {
  creatorId: string;
  creatorSlug: string;
  creatorTitle: string;
  targetType: 'tier' | 'post' | 'tip';
  targetId: string | null;
  title: string;
  grossAmount: number;
}

const TIP_PRESETS = [20000, 50000, 100000];
const REAL_GATEWAY_ENABLED =
  process.env.NEXT_PUBLIC_REAL_GATEWAY_ENABLED === 'true';

function CheckoutInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authStatus, apiFetch } = useAppContext();

  const creatorId = searchParams.get('creatorId') || '';
  const targetType = (searchParams.get('targetType') || 'tier') as
    | 'tier'
    | 'post'
    | 'tip';
  const targetId = searchParams.get('targetId');

  const [item, setItem] = useState<CheckoutItemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [tipAmount, setTipAmount] = useState(50000);

  const [couponCode, setCouponCode] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [pendingInvoiceUrl, setPendingInvoiceUrl] = useState<string | null>(null);
  const [supporterCard, setSupporterCard] = useState<SupporterCardData | null>(
    null
  );

  const handleSafeBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else if (item?.creatorSlug) {
      router.push(`/c/${item.creatorSlug}`);
    } else {
      router.push('/');
    }
  }, [item?.creatorSlug, router]);

  useEffect(() => {
    safeHideMainButton();
    const cleanup = safeSetBackButton(true, handleSafeBack);
    return cleanup;
  }, [handleSafeBack]);

  const loadItem = useCallback(async () => {
    if (!creatorId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await apiFetch<{
      creator: { id: string; slug: string; title: string };
      tiers: Array<{ id: string; title: string; price_toman: number }>;
      posts: Array<{
        id: string;
        title: string;
        single_price_toman: number | null;
      }>;
    }>(`/api/creators/${encodeURIComponent(creatorId)}`);

    if (res.ok && res.data) {
      const { creator, tiers, posts } = res.data;
      if (targetType === 'tier') {
        const tier = tiers.find((t) => t.id === targetId);
        if (tier) {
          setItem({
            creatorId: creator.id,
            creatorSlug: creator.slug,
            creatorTitle: creator.title,
            targetType: 'tier',
            targetId: tier.id,
            title: tier.title,
            grossAmount: tier.price_toman,
          });
        }
      } else if (targetType === 'post') {
        const post = posts.find((p) => p.id === targetId);
        if (post && post.single_price_toman != null) {
          setItem({
            creatorId: creator.id,
            creatorSlug: creator.slug,
            creatorTitle: creator.title,
            targetType: 'post',
            targetId: post.id,
            title: post.title,
            grossAmount: post.single_price_toman,
          });
        }
      } else {
        setItem({
          creatorId: creator.id,
          creatorSlug: creator.slug,
          creatorTitle: creator.title,
          targetType: 'tip',
          targetId: null,
          title: 'حمایت اختیاری',
          grossAmount: 50000,
        });
      }
    }
    setLoading(false);
  }, [apiFetch, creatorId, targetId, targetType]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadItem();
    }
  }, [authStatus, loadItem]);

  const effectiveGross =
    item?.targetType === 'tip' ? tipAmount : item?.grossAmount ?? 0;
  const netAmount = Math.max(0, effectiveGross - discountAmount);

  const handleApplyCoupon = async (overrideCode?: string) => {
    if (!item) return;
    const codeToUse = (overrideCode ?? couponCode).trim();
    if (!codeToUse) return;

    setCouponLoading(true);
    setCouponError(null);
    const res = await apiFetch<{
      valid: boolean;
      code?: string;
      discountAmount: number;
      netAmount: number;
      error?: string;
    }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({
        code: codeToUse,
        grossAmount: effectiveGross,
        creatorId: item.creatorId,
      }),
    });

    if (res.ok && res.data?.valid) {
      setCouponCode(res.data.code || codeToUse);
      setAppliedCode(res.data.code || codeToUse);
      setDiscountAmount(res.data.discountAmount);
      setPendingInvoiceUrl(null);
      safeHaptic('success');
    } else {
      setAppliedCode(null);
      setDiscountAmount(0);
      setCouponError(res.data?.error || res.error || 'کد وارد شده معتبر نیست');
      safeHaptic('error');
    }
    setCouponLoading(false);
  };

  // Step 1: submit checkout (NEVER calls openLink after await fetch)
  const handleCheckoutStep1 = async () => {
    if (!item || submitting) return;
    setSubmitting(true);

    const res = await apiFetch<{
      status: 'paid' | 'pending';
      supporterCard?: SupporterCardData;
      invoiceUrl?: string;
      code?: string;
      message?: string;
    }>('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        creatorId: item.creatorId,
        targetType: item.targetType,
        targetId: item.targetId,
        amount: item.targetType === 'tip' ? tipAmount : undefined,
        couponCode: appliedCode || undefined,
      }),
    });

    setSubmitting(false);

    if (res.ok && res.data?.status === 'paid' && res.data.supporterCard) {
      safeHaptic('success');
      setSupporterCard(res.data.supporterCard);
      return;
    }

    if (res.ok && res.data?.status === 'pending' && res.data.invoiceUrl) {
      setPendingInvoiceUrl(res.data.invoiceUrl);
      safeHaptic('light');
      return;
    }

    safeHaptic('error');
    void safeShowAlert(res.error || 'امکان تکمیل سفارش وجود ندارد.');
  };

  // Step 2: synchronous user gesture handler calling openLink directly
  const handleOpenGatewaySync = () => {
    if (!pendingInvoiceUrl) return;
    safeHaptic('light');
    safeOpenLink(pendingInvoiceUrl, true);
  };

  if (loading || authStatus === 'loading') {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 pb-8 arj-safe-top">
        <div className="arj-card h-56 animate-pulse" />
      </main>
    );
  }

  if (supporterCard) {
    return (
      <main className="mx-auto max-w-lg px-3 py-3">
        <SupporterCard card={supporterCard} />
      </main>
    );
  }

  if (!item) {
    return (
      <main className="mx-auto max-w-lg px-4 pb-8 arj-safe-top">
        <EmptyState
          icon={<Tag aria-hidden="true" className="h-6 w-6 text-[#6b7690]" />}
          title="مورد انتخابی یافت نشد"
          actionLabel="بازگشت"
          onAction={() => router.push('/')}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-3.5 px-4 pb-28 arj-safe-top">
      {/* TopBar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleSafeBack}
          aria-label="بازگشت"
          className="arj-iconbtn"
        >
          <ArrowRight aria-hidden="true" className="h-5 w-5" />
        </button>
        <h1 className="text-[18px] font-black text-[#0f2449]">تأیید حمایت</h1>
        <div className="w-11" />
      </div>

      {/* Exact Summary Card */}
      <section className="arj-card p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-[#0f2449] text-lg font-black text-[#f9c34f]">
            {item.creatorTitle.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] text-[#6b7690]">{item.creatorTitle}</div>
            <div className="mt-0.5 truncate text-[16px] font-black text-[#0f2449]">
              {item.title}
            </div>
          </div>
        </div>

        {item.targetType === 'tip' && (
          <div className="mt-3.5 flex gap-2">
            {TIP_PRESETS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  safeHaptic('selection');
                  setTipAmount(amt);
                  setAppliedCode(null);
                  setDiscountAmount(0);
                }}
                className={`tabular-nums flex h-12 flex-1 items-center justify-center rounded-[14px] text-[14px] font-extrabold transition-colors ${
                  tipAmount === amt
                    ? 'bg-[#0f2449] text-[#f9c34f]'
                    : 'bg-[#f4f6fa] text-[#0f2449]'
                }`}
              >
                {formatToman(amt).replace(' تومان', '')}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3.5 space-y-1 border-t border-dashed border-[#e5e9f1] pt-3 text-[14px]">
          <div className="flex items-center justify-between py-1">
            <span className="text-[#6b7690]">مبلغ</span>
            <b className="tabular-nums font-extrabold">
              {formatToman(effectiveGross)}
            </b>
          </div>

          {discountAmount > 0 && (
            <div className="flex items-center justify-between py-1 text-[#1e9e6a]">
              <span>تخفیف</span>
              <b className="tabular-nums font-extrabold">
                −{formatToman(discountAmount)}
              </b>
            </div>
          )}

          <div className="flex items-center justify-between py-1 text-[16px]">
            <b className="font-black">قابل پرداخت</b>
            <b className="tabular-nums text-[18px] font-black">
              {formatToman(netAmount)}
            </b>
          </div>
        </div>
      </section>

      {/* Exact Coupon Card */}
      <section className="arj-card p-4">
        <label
          htmlFor="coupon-input"
          className="mb-2.5 block text-[14px] font-extrabold text-[#0f2449]"
        >
          کد تخفیف
        </label>
        <div className="flex gap-2">
          <div className="flex h-[50px] flex-1 items-center rounded-[14px] bg-[#f4f6fa] px-3.5">
            <input
              id="coupon-input"
              type="text"
              dir="ltr"
              spellCheck={false}
              autoComplete="off"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="REVIEW100"
              className="h-full w-full bg-transparent text-sm font-extrabold tracking-widest text-[#0f2449] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#a3abbf] focus:outline-none"
            />
            {appliedCode && (
              <Check aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[#1e9e6a]" />
            )}
          </div>
          <button
            type="button"
            disabled={couponLoading || !couponCode.trim()}
            onClick={() => void handleApplyCoupon()}
            className="arj-btn-primary h-[50px] px-4 text-[13.5px]"
          >
            اعمال
          </button>
        </div>

        {appliedCode && (
          <div className="mt-2 text-[12px] font-bold text-[#1e9e6a]">
            کد با موفقیت اعمال شد
          </div>
        )}

        {couponError && (
          <div className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-[#d64545]">
            <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>{couponError}</span>
          </div>
        )}
      </section>

      {/* Review Mode Soft-Gold Info Banner */}
      {!REAL_GATEWAY_ENABLED && (
        <section className="flex items-center gap-2.5 rounded-[18px] bg-[#fff4d9] p-3.5">
          <Info aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-[#8a5a00]" />
          <p className="flex-1 text-[12.5px] leading-[1.8] text-[#6b4600]">
            درگاه پرداخت پس از دریافت اینماد فعال می‌شود.
          </p>
          <button
            type="button"
            onClick={() => void handleApplyCoupon('REVIEW100')}
            className="arj-btn-gold shrink-0 px-3 text-[12.5px]"
            style={{ minHeight: '40px' }}
          >
            اعمال {toPersianDigits(100)}٪
          </button>
        </section>
      )}

      {/* Step 2 Pending Invoice Card (User-Gesture-Safe) */}
      {pendingInvoiceUrl && (
        <section className="arj-enter rounded-[20px] bg-[#0f2449] p-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#f9c34f]/18 text-[#f9c34f]">
              <FileText aria-hidden="true" className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <div className="font-extrabold">فاکتور آماده پرداخت است</div>
              <div className="mt-0.5 text-[12px] text-[#b9c5dd]">
                مرحله {toPersianDigits(2)} از {toPersianDigits(2)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenGatewaySync}
            className="arj-btn-gold mt-3.5 flex w-full items-center justify-center gap-2 text-[14px]"
          >
            <span>انتقال به درگاه پرداخت</span>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          </button>
        </section>
      )}

      {/* Sticky Bottom CTA Bar */}
      {!pendingInvoiceUrl && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 bg-white px-4 pt-3.5 shadow-[0_-8px_24px_rgba(15,36,73,0.06)]"
          style={{
            paddingBottom:
              'max(20px, var(--arj-safe-bottom), env(safe-area-inset-bottom))',
          }}
        >
          <div className="mx-auto max-w-lg">
            <button
              type="button"
              disabled={submitting || (!REAL_GATEWAY_ENABLED && netAmount > 0)}
              onClick={() => void handleCheckoutStep1()}
              className="arj-btn-primary flex w-full items-center justify-center gap-2 text-[14.5px]"
              style={{ minHeight: '50px' }}
            >
              <Check aria-hidden="true" className="h-4 w-4" />
              <span>
                {submitting
                  ? 'در حال ثبت…'
                  : netAmount === 0
                  ? 'فعال‌سازی'
                  : 'ایجاد فاکتور'}
              </span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-lg px-4 py-8">
          <div className="arj-card h-56 animate-pulse" />
        </main>
      }
    >
      <CheckoutInner />
    </Suspense>
  );
}
