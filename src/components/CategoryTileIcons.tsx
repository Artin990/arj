'use client';

export function CategoryTileIcon({ id }: { id: string }) {
  switch (id) {
    case 'educational':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="edu-cap" x1="6" y1="10" x2="42" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1E3F8A" />
              <stop offset="100%" stopColor="#0B1F4B" />
            </linearGradient>
            <linearGradient id="edu-gold" x1="16" y1="18" x2="36" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FAD568" />
              <stop offset="100%" stopColor="#E09B18" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="40" rx="13" ry="3" fill="#0B1F4B" fillOpacity="0.1" />
          <path d="M13 23.5V31.5C13 34.5 17.9 37 24 37C30.1 37 35 34.5 35 31.5V23.5L24 28.5L13 23.5Z" fill="url(#edu-gold)" />
          <path d="M24 10L42 18.5L24 27L6 18.5L24 10Z" fill="url(#edu-cap)" />
          <path d="M24 10L42 18.5L24 22.5V10Z" fill="#FFFFFF" fillOpacity="0.14" />
          <path d="M38.5 20.2V31" stroke="#E09B18" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="38.5" cy="32.5" r="2.6" fill="#FAD568" />
        </svg>
      );

    case 'studio':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <ellipse cx="24" cy="40.5" rx="13" ry="2.6" fill="#0B1F4B" fillOpacity="0.1" />
          <rect x="9" y="12" width="30" height="24" rx="8" fill="#0B1F4B" />
          <path d="M18 24H30M26 19L31 24L26 29" stroke="#FAD568" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'shop':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="shop-bag" x1="10" y1="15" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FAD568" />
              <stop offset="100%" stopColor="#DC9614" />
            </linearGradient>
            <linearGradient id="shop-flap" x1="14" y1="15" x2="34" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1B3A7D" />
              <stop offset="100%" stopColor="#0B1F4B" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="41" rx="13" ry="2.8" fill="#0B1F4B" fillOpacity="0.1" />
          <path d="M18 17V14C18 10.7 20.7 8 24 8C27.3 8 30 10.7 30 14V17" stroke="#0B1F4B" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="10" y="16" width="28" height="23" rx="7" fill="url(#shop-bag)" />
          <path d="M10 21C10 18.2 12.2 16 15 16H33C35.8 16 38 18.2 38 21V23H10V21Z" fill="url(#shop-flap)" />
          <circle cx="18.5" cy="28" r="2" fill="#0B1F4B" />
          <circle cx="29.5" cy="28" r="2" fill="#0B1F4B" />
          <path d="M18.5 28C18.5 31 21 33 24 33C27 33 29.5 31 29.5 28" stroke="#0B1F4B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'article':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="art-page" x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#0B1F4B" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="41" rx="13" ry="2.6" fill="#0B1F4B" fillOpacity="0.1" />
          <rect x="11" y="9" width="26" height="30" rx="6" fill="url(#art-page)" />
          <rect x="16" y="15" width="12" height="3.2" rx="1.6" fill="#FAD568" />
          <rect x="16" y="21.5" width="16" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.88" />
          <rect x="16" y="26.8" width="14" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.62" />
          <rect x="16" y="32" width="10" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.45" />
          <path d="M30 9H34V18L32 16.2L30 18V9Z" fill="#E8A825" />
        </svg>
      );

    case 'podcast':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="pod-mic" x1="18" y1="8" x2="30" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FAD568" />
              <stop offset="100%" stopColor="#E09B18" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="41" rx="11" ry="2.5" fill="#0B1F4B" fillOpacity="0.1" />
          <rect x="18" y="8" width="12" height="20" rx="6" fill="url(#pod-mic)" />
          <path d="M21 14H27M21 18H27" stroke="#0B1F4B" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M13 22C13 28.1 17.9 33 24 33C30.1 33 35 28.1 35 22" stroke="#0B1F4B" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M24 33V38.5M18 38.5H30" stroke="#0B1F4B" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );

    case 'recipe':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rec-hat" x1="12" y1="10" x2="36" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F766E" />
              <stop offset="100%" stopColor="#0B4F4A" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="40.5" rx="13" ry="2.6" fill="#0B1F4B" fillOpacity="0.1" />
          <path d="M15 26C11.7 26 9 23.3 9 20C9 17.2 11 14.8 13.7 14.2C14.9 10.6 18.3 8 22.3 8C23.5 8 24.6 8.2 25.6 8.7C26.7 8.2 27.9 8 29.2 8.2C33.1 8.8 36 12.1 36 16.1C37.8 17.1 39 19 39 21.2C39 23.9 36.8 26 34 26H15Z" fill="url(#rec-hat)" />
          <rect x="13" y="25" width="22" height="11" rx="3.5" fill="#0B1F4B" />
          <rect x="13" y="31.5" width="22" height="4.5" rx="2.2" fill="#E8A825" />
        </svg>
      );

    case 'behind_scenes':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="vip-star" x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCE07A" />
              <stop offset="100%" stopColor="#DC9512" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="41" rx="12" ry="2.6" fill="#0B1F4B" fillOpacity="0.1" />
          <circle cx="24" cy="23" r="15" fill="#0B1F4B" />
          <path d="M24 12.5L26.8 18.8L33.6 19.6L28.5 24.1L29.9 30.8L24 27.3L18.1 30.8L19.5 24.1L14.4 19.6L21.2 18.8L24 12.5Z" fill="url(#vip-star)" />
        </svg>
      );

    case 'subs':
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="sub-crown" x1="8" y1="12" x2="40" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCE07A" />
              <stop offset="100%" stopColor="#DC9614" />
            </linearGradient>
          </defs>
          <ellipse cx="24" cy="40.5" rx="14" ry="2.6" fill="#0B1F4B" fillOpacity="0.1" />
          <path d="M9 17L16.5 23L24 12L31.5 23L39 17L36 33H12L9 17Z" fill="url(#sub-crown)" />
          <rect x="11.5" y="32" width="25" height="5" rx="2.5" fill="#0B1F4B" />
          <circle cx="24" cy="24.5" r="2.4" fill="#0B1F4B" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
          <ellipse cx="24" cy="41" rx="12" ry="2.4" fill="#0B1F4B" fillOpacity="0.08" />
          <rect x="10" y="10" width="12.5" height="12.5" rx="4" fill="#0B1F4B" />
          <rect x="25.5" y="10" width="12.5" height="12.5" rx="4" fill="#E8A825" />
          <rect x="10" y="25.5" width="12.5" height="12.5" rx="4" fill="#94A3B8" fillOpacity="0.55" />
          <rect x="25.5" y="25.5" width="12.5" height="12.5" rx="4" fill="#1E3F8A" />
        </svg>
      );
  }
}
