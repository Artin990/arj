'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Home, Ticket, Sparkles, User } from 'lucide-react';
import { safeHaptic } from '@/lib/eitaa';

function BottomNavInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (
    pathname.startsWith('/p/') ||
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/admin')
  ) {
    return null;
  }

  const isSubs = pathname === '/' && searchParams.get('tab') === 'subs';
  const isHome = pathname === '/' && !isSubs;
  const isStudio = pathname.startsWith('/studio');
  const isSettings = pathname.startsWith('/settings');

  const items = [
    { href: '/', label: 'خانه', icon: Home, active: isHome },
    { href: '/?tab=subs', label: 'اشتراک‌ها', icon: Ticket, active: isSubs },
    { href: '/studio', label: 'استودیو', icon: Sparkles, active: isStudio },
    { href: '/settings', label: 'پروفایل', icon: User, active: isSettings },
  ];

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pt-6"
      style={{
        background:
          'linear-gradient(transparent, var(--arj-bg) 45%)',
        paddingBottom:
          'max(18px, var(--arj-safe-bottom), env(safe-area-inset-bottom))',
      }}
    >
      <nav
        aria-label="ناوبری اصلی"
        className="pointer-events-auto mx-auto flex h-[72px] max-w-md items-center gap-1 rounded-[26px] border border-[var(--arj-line)] bg-[var(--arj-card-bg)] p-1.5 shadow-[0_10px_30px_rgba(15,36,73,0.12)]"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              onClick={() => safeHaptic('selection')}
              className={`flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11.5px] transition-all duration-150 active:scale-[0.95] ${
                item.active
                  ? 'bg-[var(--arj-surf-2)] font-extrabold text-[var(--arj-navy)]'
                  : 'font-medium text-[var(--arj-muted)] hover:bg-[var(--arj-surf)]'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Icon
                  aria-hidden="true"
                  className="h-[22px] w-[22px]"
                  strokeWidth={item.active ? 2.1 : 1.7}
                />
                {item.active && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -left-1 h-[7px] w-[7px] rounded-full bg-[#f9c34f]"
                  />
                )}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
