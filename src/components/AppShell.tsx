'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  getEitaaWebApp,
  isDemoModeEnabled,
  isInsideEitaa,
  safeClose,
  safeExpand,
  safeReady,
  safeShowAlert,
  syncThemeAndViewportCssVars,
} from '@/lib/eitaa';
import { OfflineBanner } from '@/components/OfflineBanner';
import { BottomNav } from '@/components/BottomNav';

export interface AppUser {
  id: string;
  eitaa_user_id: number;
  first_name: string | null;
  last_name: string | null;
  allows_write_to_pm: boolean;
  notifications_enabled: boolean;
}

interface DialogState {
  type: 'alert' | 'confirm';
  title?: string;
  message: string;
  resolve: (value: boolean) => void;
}

interface AppContextValue {
  user: AppUser | null;
  token: string | null;
  authStatus: 'loading' | 'authenticated' | 'expired' | 'error' | 'outside_eitaa';
  authError: string | null;
  isDemo: boolean;
  isOnline: boolean;
  hasNetworkError: boolean;
  apiFetch: <T = unknown>(
    path: string,
    init?: RequestInit
  ) => Promise<{ ok: boolean; status: number; data: T | null; error?: string; code?: string }>;
  getCached: <T = unknown>(path: string) => T | null;
  clearCache: (prefix?: string) => void;
  retryConnection: () => void;
  setUser: React.Dispatch<React.SetStateAction<AppUser | null>>;
}

const AppContext = createContext<AppContextValue | null>(null);

const TOKEN_STORAGE_KEY = 'arj_jwt';
const DEVICE_STORAGE_KEY = 'arj_device_id';

function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now()}`;
  }
}

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function parseStartParamRoute(startParam: string | null): string | null {
  if (!startParam) return null;
  const trimmed = startParam.trim();
  if (trimmed.startsWith('p_') && trimmed.length > 2) {
    return `/p/${encodeURIComponent(trimmed.slice(2))}`;
  }
  // Phase 6 hook: c_{slug}_ref_{uid}
  const refMatch = /^c_([a-zA-Z0-9_-]+)_ref_([a-zA-Z0-9_-]+)$/.exec(trimmed);
  if (refMatch) {
    return `/c/${encodeURIComponent(refMatch[1])}?ref=${encodeURIComponent(refMatch[2])}`;
  }
  if (trimmed.startsWith('c_') && trimmed.length > 2) {
    return `/c/${encodeURIComponent(trimmed.slice(2))}`;
  }
  return null;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppShell');
  }
  return ctx;
}

function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="arj-page-enter">
      {children}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin')) {
    return <>{children}</>;
  }
  return <MiniAppShell>{children}</MiniAppShell>;
}

function MiniAppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [user, setUser] = useState<AppUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const cacheRef = useRef<Map<string, unknown>>(new Map());
  const inflightGetRef = useRef<
    Map<
      string,
      Promise<{
        ok: boolean;
        status: number;
        data: unknown;
        error?: string;
        code?: string;
      }>
    >
  >(new Map());
  const authStartedRef = useRef(false);

  const [authStatus, setAuthStatus] = useState<
    'loading' | 'authenticated' | 'expired' | 'error' | 'outside_eitaa'
  >('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasNetworkError, setHasNetworkError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const expiredHandledRef = useRef(false);
  const startParamRoutedRef = useRef(false);

  const handleAuthExpired = useCallback(() => {
    if (expiredHandledRef.current) return;
    expiredHandledRef.current = true;
    tokenRef.current = null;
    setToken(null);
    writeStoredToken(null);
    setAuthStatus('expired');
    setAuthError('نشست شما منقضی شده است. لطفاً برنامک را ببندید و دوباره باز کنید.');

    void safeShowAlert(
      'نشست شما منقضی شده است. لطفاً برنامک را ببندید و دوباره باز کنید.'
    ).then(() => {
      safeClose();
    });
  }, []);

  const performPreloadAuth = useCallback(async () => {
    setAuthStatus('loading');
    setAuthError(null);
    setHasNetworkError(false);

    const wa = getEitaaWebApp();
    const insideEitaa = isInsideEitaa();
    const demoAllowed = !insideEitaa && isDemoModeEnabled();
    setIsDemo(demoAllowed);

    if (!insideEitaa && !demoAllowed) {
      setAuthStatus('outside_eitaa');
      return;
    }

    const deviceId = getOrCreateDeviceId();
    const urlParams =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : null;
    const startParam =
      wa?.initDataUnsafe?.start_param || urlParams?.get('startapp') || null;

    // Keep cached token in ref while re-authenticating or if already valid
    const cached = readStoredToken();
    if (cached && !tokenRef.current) {
      tokenRef.current = cached;
      setToken(cached);
    }

    try {
      const res = await fetch('/api/auth/eitaa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          initData: insideEitaa ? wa?.initData || '' : '',
          deviceId,
          demo: demoAllowed,
          startParam,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        token?: string;
        user?: AppUser;
        startParam?: string | null;
        code?: string;
        error?: string;
      } | null;

      if (res.status === 401 && data?.code === 'AUTH_DATE_EXPIRED') {
        handleAuthExpired();
        return;
      }

      if (!res.ok || !data?.token || !data?.user) {
        setAuthStatus('error');
        setAuthError(data?.error || 'خطا در ورود به حساب کاربری.');
        return;
      }

      tokenRef.current = data.token;
      setToken(data.token);
      writeStoredToken(data.token);
      setUser(data.user);
      setAuthStatus('authenticated');

      if (
        !startParamRoutedRef.current &&
        typeof window !== 'undefined' &&
        window.location.pathname === '/'
      ) {
        const targetRoute = parseStartParamRoute(data.startParam ?? startParam);
        if (targetRoute) {
          startParamRoutedRef.current = true;
          router.replace(targetRoute);
        }
      }
    } catch {
      setHasNetworkError(true);
      setAuthStatus('error');
      setAuthError('خطا در برقراری ارتباط با سرور.');
    }
  }, [handleAuthExpired, router]);

  // SDK initialization, theme/viewport sync, SettingsButton, online/offline listeners
  useEffect(() => {
    safeReady();
    safeExpand();
    syncThemeAndViewportCssVars();

    const wa = getEitaaWebApp();

    const onThemeChanged = () => syncThemeAndViewportCssVars();
    const onViewportChanged = (payload?: unknown) => {
      const event = payload as { isStateStable?: boolean } | undefined;
      if (!event || event.isStateStable === true) {
        syncThemeAndViewportCssVars();
      }
    };

    wa?.onEvent?.('themeChanged', onThemeChanged);
    wa?.onEvent?.('viewportChanged', onViewportChanged);

    const onSettingsClick = () => {
      router.push('/settings');
    };
    if (wa?.SettingsButton) {
      wa.SettingsButton.show();
      wa.SettingsButton.onClick(onSettingsClick);
    }

    const onOnline = () => {
      setIsOnline(true);
      setHasNetworkError(false);
    };
    const onOffline = () => {
      setIsOnline(false);
    };

    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onCustomDialog = (ev: Event) => {
      const customEv = ev as CustomEvent<DialogState>;
      if (customEv.detail) {
        setDialog(customEv.detail);
      }
    };
    window.addEventListener('arj:dialog', onCustomDialog);

    if (!authStartedRef.current) {
      authStartedRef.current = true;
      void performPreloadAuth();
    }

    return () => {
      wa?.offEvent?.('themeChanged', onThemeChanged);
      wa?.offEvent?.('viewportChanged', onViewportChanged);
      wa?.SettingsButton?.offClick(onSettingsClick);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('arj:dialog', onCustomDialog);
    };
  }, [performPreloadAuth, router]);

  const apiFetch = useCallback(
    async <T = unknown,>(
      path: string,
      init: RequestInit = {}
    ): Promise<{
      ok: boolean;
      status: number;
      data: T | null;
      error?: string;
      code?: string;
    }> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        return {
          ok: false,
          status: 0,
          data: null,
          error: 'اتصال اینترنت برقرار نیست.',
          code: 'OFFLINE',
        };
      }

      const method = (init.method || 'GET').toUpperCase();
      if (method === 'GET') {
        const existing = inflightGetRef.current.get(path);
        if (existing) {
          return existing as Promise<{
            ok: boolean;
            status: number;
            data: T | null;
            error?: string;
            code?: string;
          }>;
        }
      }

      const headers = new Headers(init.headers);
      const currentToken = tokenRef.current;
      if (currentToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${currentToken}`);
      }
      if (
        init.body &&
        !(init.body instanceof FormData) &&
        !headers.has('Content-Type')
      ) {
        headers.set('Content-Type', 'application/json');
      }

      const execPromise = (async () => {
        try {
          const res = await fetch(path, { ...init, headers });
          setHasNetworkError(false);

          const data = (await res.json().catch(() => null)) as
            | (T & { code?: string; error?: string; message?: string })
            | null;

          if (res.status === 401 && data?.code === 'AUTH_DATE_EXPIRED') {
            handleAuthExpired();
            return {
              ok: false,
              status: 401,
              data: null,
              code: 'AUTH_DATE_EXPIRED',
              error: data.error,
            };
          }

          if (!res.ok) {
            return {
              ok: false,
              status: res.status,
              data,
              code: data?.code,
              error: data?.error || data?.message || 'خطایی رخ داد.',
            };
          }

          if (method === 'GET') {
            cacheRef.current.set(path, data);
          } else {
            // Any mutation invalidates cached GET responses so subsequent screens stay fresh
            cacheRef.current.clear();
          }

          return { ok: true, status: res.status, data };
        } catch {
          setHasNetworkError(true);
          return {
            ok: false,
            status: 0,
            data: null,
            error: 'خطا در اتصال به شبکه.',
            code: 'NETWORK_ERROR',
          };
        } finally {
          if (method === 'GET') {
            inflightGetRef.current.delete(path);
          }
        }
      })();

      if (method === 'GET') {
        inflightGetRef.current.set(path, execPromise);
      }
      return execPromise;
    },
    [handleAuthExpired]
  );

  const getCached = useCallback(<T = unknown,>(path: string): T | null => {
    return (cacheRef.current.get(path) as T | undefined) ?? null;
  }, []);

  const clearCache = useCallback((prefix?: string) => {
    if (!prefix) {
      cacheRef.current.clear();
      return;
    }
    for (const key of Array.from(cacheRef.current.keys())) {
      if (key.startsWith(prefix)) {
        cacheRef.current.delete(key);
      }
    }
  }, []);

  // Background route & API warmup once authenticated for instant page switching
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const timer = window.setTimeout(() => {
      router.prefetch('/posts');
      router.prefetch('/studio');
      router.prefetch('/settings');
      if (!cacheRef.current.has('/api/explore')) {
        void apiFetch('/api/explore');
      }
      if (!cacheRef.current.has('/api/posts')) {
        void apiFetch('/api/posts');
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [apiFetch, authStatus, router]);

  const retryConnection = useCallback(() => {
    setRetrying(true);
    setHasNetworkError(false);
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }
    void performPreloadAuth().finally(() => {
      setRetrying(false);
    });
  }, [performPreloadAuth]);

  const showOffline = !isOnline || hasNetworkError;

  return (
    <AppContext.Provider
      value={{
        user,
        token,
        authStatus,
        authError,
        isDemo,
        isOnline,
        hasNetworkError,
        apiFetch,
        getCached,
        clearCache,
        retryConnection,
        setUser,
      }}
    >
      <div className="min-h-[var(--arj-viewport-stable-height)] arj-surface arj-safe-bottom">
        {showOffline && (
          <OfflineBanner onRetry={retryConnection} retrying={retrying} />
        )}

        {authStatus === 'outside_eitaa' ? (
          <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center gap-4 px-5 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--tg-theme-secondary-bg-color,#f1f5f9)] text-3xl">
              🌿
            </div>
            <h1 className="text-xl font-bold">ارج فقط درون ایتا اجرا می‌شود</h1>
            <p className="text-sm leading-7 arj-hint">
              برای استفاده از باشگاه حامیان و دسترسی به محتوای ویژه، این برنامه را مستقیماً از داخل ایتا باز کنید.
            </p>
            <a
              href="https://eitaa.com/arj_app"
              className="arj-btn-primary inline-flex min-h-[44px] items-center justify-center px-6 text-sm font-semibold"
            >
              باز کردن ارج در ایتا
            </a>
          </main>
        ) : authStatus === 'expired' ? (
          <main className="mx-auto flex max-w-lg flex-col items-center justify-center gap-4 px-4 py-16 text-center">
            <h1 className="text-lg font-bold">نشست منقضی شد</h1>
            <p className="text-sm arj-hint">{authError}</p>
            <button
              type="button"
              onClick={() => safeClose()}
              className="arj-btn-primary px-6 text-sm"
            >
              بستن برنامک
            </button>
          </main>
        ) : authStatus === 'error' && !user ? (
          <main className="mx-auto flex max-w-lg flex-col items-center justify-center gap-4 px-4 py-16 text-center">
            <h1 className="text-lg font-bold">خطا در اتصال</h1>
            <p className="text-sm arj-hint">{authError}</p>
            <button
              type="button"
              onClick={retryConnection}
              className="arj-btn-primary px-6 text-sm"
            >
              تلاش مجدد
            </button>
          </main>
        ) : (
          <>
            <PageTransition>{children}</PageTransition>
            <BottomNav />
          </>
        )}

        {/* Native-style fallback dialog for ?demo=1 outside Eitaa */}
        {dialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="arj-card w-full max-w-sm p-5 shadow-xl">
              {dialog.title && (
                <h2 className="mb-2 text-base font-bold">{dialog.title}</h2>
              )}
              <p className="mb-5 text-sm leading-6">{dialog.message}</p>
              <div className="flex items-center justify-end gap-2">
                {dialog.type === 'confirm' && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = dialog.resolve;
                      setDialog(null);
                      res(false);
                    }}
                    className="arj-btn-secondary px-4 text-sm"
                  >
                    انصراف
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const res = dialog.resolve;
                    setDialog(null);
                    res(true);
                  }}
                  className="arj-btn-primary px-5 text-sm"
                >
                  تأیید
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
