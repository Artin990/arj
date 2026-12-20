'use client';

import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="arj-card flex flex-col items-center justify-center gap-4 px-6 py-10 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#f4f6fa]">
        {icon}
      </div>
      <p className="text-[15px] font-extrabold text-[#0f2449]">{title}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="arj-btn-gold px-6 text-[13.5px]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
