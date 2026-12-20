'use client';

import { WifiOff, RefreshCw } from 'lucide-react';

interface OfflineBannerProps {
  onRetry: () => void;
  retrying?: boolean;
}

export function OfflineBanner({ onRetry, retrying = false }: OfflineBannerProps) {
  return (
    <div role="alert" className="sticky top-0 z-50 px-4 pt-3">
      <div className="mx-auto flex max-w-lg items-center gap-2.5 rounded-[18px] bg-[#0f2449] px-3.5 py-2.5 text-white shadow-[0_10px_24px_rgba(15,36,73,0.18)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#f9c34f]/18 text-[#f9c34f]">
          <WifiOff aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="flex-1 text-[13px] font-bold">
          اتصال اینترنت برقرار نیست
        </span>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="arj-btn-gold inline-flex shrink-0 items-center gap-1.5 px-3 text-xs"
          style={{ minHeight: '38px' }}
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`}
          />
          <span>تلاش مجدد</span>
        </button>
      </div>
    </div>
  );
}
