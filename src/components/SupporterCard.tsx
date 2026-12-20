'use client';

import Link from 'next/link';
import { Check, Share2, Eye, Crown } from 'lucide-react';
import { safeOpenEitaaLink, safeHaptic } from '@/lib/eitaa';
import { formatPersianDate } from '@/lib/format';

export interface SupporterCardData {
  creatorTitle: string;
  creatorSlug: string;
  targetType: 'tier' | 'post' | 'tip';
  targetId: string | null;
  targetTitle: string;
  supporterName: string;
  createdAt: string;
  shareUrl: string;
}

export function SupporterCard({ card }: { card: SupporterCardData }) {
  const destination =
    card.targetType === 'post' && card.targetId
      ? `/p/${card.targetId}`
      : `/c/${card.creatorSlug}`;

  const handleShare = () => {
    safeHaptic('light');
    safeOpenEitaaLink(card.shareUrl);
  };

  return (
    <div className="relative min-h-[calc(100dvh-2rem)] overflow-hidden rounded-[28px] bg-[#0f2449] pb-8 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(80% 50% at 50% 28%, rgba(249,195,79,0.22), transparent 70%)',
        }}
      />

      <div className="relative px-6 pt-10 text-center">
        <div
          className="mx-auto flex h-[78px] w-[78px] items-center justify-center rounded-full bg-[#f9c34f] text-[#0f2449]"
          style={{
            boxShadow:
              '0 0 0 12px rgba(249,195,79,0.18), 0 0 0 26px rgba(249,195,79,0.08)',
          }}
        >
          <Check aria-hidden="true" className="h-10 w-10" strokeWidth={2.8} />
        </div>

        <h1 className="mt-8 text-[24px] font-black text-white">
          کارت حامی فعال شد
        </h1>
        <p className="mt-1.5 text-sm font-semibold text-[#b9c5dd]">
          {card.creatorTitle}
        </p>
      </div>

      {/* Ticket Card with Gold-Navy Striped Top Border */}
      <section className="arj-enter relative mx-5 mt-7 overflow-hidden rounded-[26px] bg-white p-5 text-[#0f2449] shadow-xl">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-2"
          style={{
            background:
              'repeating-linear-gradient(90deg, #f9c34f 0 20px, #0f2449 20px 40px)',
          }}
        />

        <div className="mt-1.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img
              src="/images/arj-logo.png"
              alt="ارج"
              width={30}
              height={30}
              className="h-[30px] w-[30px] rounded-[9px] object-cover"
            />
            <span className="text-[17px] font-black text-[#0f2449]" translate="no">
              ارج
            </span>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-[#f9c34f] px-3 py-1 text-[11.5px] font-extrabold text-[#0f2449]">
            <Crown aria-hidden="true" className="h-3 w-3" />
            حامی
          </span>
        </div>

        <div className="mt-4 text-sm">
          {[
            ['عنوان', card.targetTitle],
            ['نام حامی', card.supporterName],
            ['تاریخ', formatPersianDate(card.createdAt)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between border-b border-dashed border-[#e5e9f1] py-2.5"
            >
              <span className="text-[#6b7690]">{label}</span>
              <b className="font-extrabold text-[#0f2449]">{value}</b>
            </div>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <Link
            href={destination}
            className="arj-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 text-[13.5px]"
          >
            <Eye aria-hidden="true" className="h-4 w-4" />
            <span>مشاهده محتوا</span>
          </Link>

          <button
            type="button"
            onClick={handleShare}
            className="arj-btn-gold inline-flex flex-1 items-center justify-center gap-1.5 text-[13.5px]"
          >
            <Share2 aria-hidden="true" className="h-4 w-4" />
            <span>اشتراک‌گذاری</span>
          </button>
        </div>
      </section>
    </div>
  );
}
