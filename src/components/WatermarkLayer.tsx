'use client';

import { toPersianDigits } from '@/lib/format';

interface WatermarkLayerProps {
  eitaaUserId: number | string;
}

export function WatermarkLayer({ eitaaUserId }: WatermarkLayerProps) {
  const label = `ارج • ${toPersianDigits(eitaaUserId)}`;
  const items = Array.from({ length: 18 }, (_, i) => i);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none"
      style={{ opacity: 0.06 }}
    >
      <div className="grid h-full w-full grid-cols-3 gap-10 p-6">
        {items.map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-center whitespace-nowrap text-sm font-bold"
            style={{
              transform: 'rotate(-24deg)',
              color: 'var(--tg-theme-text-color)',
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
