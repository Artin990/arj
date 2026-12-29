'use client';

export interface EitaaThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  section_separator_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
  bottom_bar_bg_color?: string;
}

export interface EitaaSafeAreaInset {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface EitaaMainButtonParams {
  text?: string;
  color?: string;
  text_color?: string;
  is_active?: boolean;
  is_visible?: boolean;
  has_shine_effect?: boolean;
}

export interface EitaaPopupButton {
  id?: string;
  type?: 'default' | 'ok' | 'close' | 'cancel' | 'destructive';
  text?: string;
}

export interface EitaaPopupParams {
  title?: string;
  message: string;
  buttons?: EitaaPopupButton[];
}

export interface EitaaBiometricManager {
  isInited: boolean;
  isBiometricAvailable: boolean;
  biometricType?: 'finger' | 'face' | 'unknown';
  isAccessRequested: boolean;
  isAccessGranted: boolean;
  isBiometricTokenSaved: boolean;
  deviceId?: string;
  init: (callback?: () => void) => void;
  requestAccess: (
    params: { reason?: string },
    callback?: (granted: boolean) => void
  ) => void;
  authenticate: (
    params: { reason?: string },
    callback?: (success: boolean, token?: string) => void
  ) => void;
}

export interface EitaaWebApp {
  initData?: string;
  initDataUnsafe?: {
    start_param?: string;
    auth_date?: number;
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      allows_write_to_pm?: boolean;
    };
  };
  version?: string;
  platform?: string;
  colorScheme?: 'light' | 'dark';
  themeParams?: EitaaThemeParams;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: EitaaSafeAreaInset;
  contentSafeAreaInset?: EitaaSafeAreaInset;

  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  isVersionAtLeast?: (version: string) => boolean;

  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;

  enableWindowSecure?: () => void;
  disableWindowSecure?: () => void;

  downloadFile?: (
    params: { url: string; file_name: string },
    callback?: (accepted: boolean) => void
  ) => void;

  openLink?: (url: string, options?: { try_browser?: boolean; try_instant_view?: boolean }) => void;
  openEitaaLink?: (url: string) => void;

  showAlert?: (message: string, callback?: () => void) => void;
  showConfirm?: (message: string, callback?: (confirmed: boolean) => void) => void;
  showPopup?: (params: EitaaPopupParams, callback?: (buttonId: string) => void) => void;

  // Phase 6 extension hooks
  BiometricManager?: EitaaBiometricManager;
  showScanQrPopup?: (
    params: { text?: string },
    callback?: (text: string) => boolean | void
  ) => void;
  closeScanQrPopup?: () => void;

  onEvent?: (eventType: string, eventHandler: (payload?: unknown) => void) => void;
  offEvent?: (eventType: string, eventHandler: (payload?: unknown) => void) => void;

  BackButton?: {
    isVisible?: boolean;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };

  SettingsButton?: {
    isVisible?: boolean;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };

  MainButton?: {
    text?: string;
    isVisible?: boolean;
    isActive?: boolean;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress: (leaveActive?: boolean) => void;
    hideProgress: () => void;
    setParams: (params: EitaaMainButtonParams) => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };

  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
}

declare global {
  interface Window {
    Eitaa?: {
      WebApp?: EitaaWebApp;
    };
  }
}

export function getEitaaWebApp(): EitaaWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Eitaa?.WebApp ?? null;
}

export function isInsideEitaa(): boolean {
  const wa = getEitaaWebApp();
  return Boolean(wa && typeof wa.initData === 'string' && wa.initData.length > 0);
}

export function isDemoModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO !== 'true') return false;
  if (isInsideEitaa()) return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('demo') === '1';
}

export function safeReady(): void {
  const wa = getEitaaWebApp();
  if (typeof wa?.ready === 'function') {
    wa.ready();
  }
}

export function safeExpand(): void {
  const wa = getEitaaWebApp();
  if (typeof wa?.expand === 'function') {
    wa.expand();
  }
}

export function safeClose(): void {
  const wa = getEitaaWebApp();
  if (typeof wa?.close === 'function') {
    wa.close();
  }
}

export function safeEnableWindowSecure(): boolean {
  const wa = getEitaaWebApp();
  if (isInsideEitaa() && typeof wa?.enableWindowSecure === 'function') {
    wa.enableWindowSecure();
    return true;
  }
  return false;
}

export function safeDisableWindowSecure(): boolean {
  const wa = getEitaaWebApp();
  if (isInsideEitaa() && typeof wa?.disableWindowSecure === 'function') {
    wa.disableWindowSecure();
    return true;
  }
  return false;
}

export function safeDownloadFile(url: string, fileName: string): void {
  const wa = getEitaaWebApp();
  const supportsDownload =
    isInsideEitaa() &&
    typeof wa?.downloadFile === 'function';

  if (supportsDownload && wa?.downloadFile) {
    wa.downloadFile({ url, file_name: fileName });
    return;
  }
  // Safe browser fallback for ?demo=1 or older WebView versions
  if (typeof window !== 'undefined') {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

/**
 * MUST be called synchronously inside a user gesture (click) handler.
 */
export function safeOpenLink(url: string, tryBrowser = true): void {
  const wa = getEitaaWebApp();
  if (isInsideEitaa() && typeof wa?.openLink === 'function') {
    wa.openLink(url, { try_browser: tryBrowser });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function safeOpenEitaaLink(url: string): void {
  const wa = getEitaaWebApp();
  if (isInsideEitaa() && typeof wa?.openEitaaLink === 'function') {
    wa.openEitaaLink(url);
    return;
  }
  safeOpenLink(url, true);
}

export function safeShowAlert(
  message: string,
  onFallbackToast?: (msg: string) => void
): Promise<void> {
  return new Promise((resolve) => {
    const wa = getEitaaWebApp();
    if (typeof wa?.showAlert === 'function' && isInsideEitaa()) {
      wa.showAlert(message, () => resolve());
      return;
    }
    if (onFallbackToast) {
      onFallbackToast(message);
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('arj:dialog', {
          detail: { type: 'alert', message, resolve },
        })
      );
      return;
    }
    resolve();
  });
}

export function safeShowConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const wa = getEitaaWebApp();
    if (typeof wa?.showConfirm === 'function' && isInsideEitaa()) {
      wa.showConfirm(message, (ok) => resolve(Boolean(ok)));
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('arj:dialog', {
          detail: { type: 'confirm', message, resolve },
        })
      );
      return;
    }
    resolve(false);
  });
}

export function safeShowPopup(params: EitaaPopupParams): Promise<string> {
  return new Promise((resolve) => {
    const wa = getEitaaWebApp();
    if (typeof wa?.showPopup === 'function' && isInsideEitaa()) {
      wa.showPopup(params, (buttonId) => resolve(buttonId || 'close'));
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('arj:dialog', {
          detail: {
            type: 'alert',
            title: params.title,
            message: params.message,
            resolve: () => resolve('ok'),
          },
        })
      );
      return;
    }
    resolve('close');
  });
}

export function safeHaptic(
  type: 'success' | 'warning' | 'error' | 'light' | 'selection'
): void {
  const wa = getEitaaWebApp();
  const hf = wa?.HapticFeedback;
  if (!hf) return;
  if (type === 'selection') {
    hf.selectionChanged?.();
  } else if (type === 'light') {
    hf.impactOccurred?.('light');
  } else {
    hf.notificationOccurred?.(type);
  }
}

export function safeSetMainButton(
  params: EitaaMainButtonParams,
  onClick?: () => void
): () => void {
  const wa = getEitaaWebApp();
  const mb = wa?.MainButton;
  if (!mb) return () => {};

  mb.setParams({
    text: params.text,
    color: params.color,
    text_color: params.text_color,
    is_visible: params.is_visible,
    is_active: params.is_active,
  });

  if (params.is_visible) {
    mb.show();
  } else {
    mb.hide();
  }

  if (onClick) {
    mb.onClick(onClick);
    return () => {
      mb.offClick(onClick);
      mb.hide();
    };
  }

  return () => {
    mb.hide();
  };
}

export function safeHideMainButton(): void {
  const wa = getEitaaWebApp();
  wa?.MainButton?.hide();
}

export function safeSetBackButton(visible: boolean, onClick?: () => void): () => void {
  const wa = getEitaaWebApp();
  const bb = wa?.BackButton;
  if (!bb) return () => {};

  if (visible) {
    bb.show();
    if (onClick) {
      bb.onClick(onClick);
      return () => {
        bb.offClick(onClick);
        bb.hide();
      };
    }
  } else {
    bb.hide();
  }
  return () => {};
}

/**
 * Phase 6 Extension Hook: BiometricManager (requires BOTH version >= 1.6 AND BiometricManager)
 */
export function isBiometricSupported(): boolean {
  const wa = getEitaaWebApp();
  return Boolean(
    typeof wa?.isVersionAtLeast === 'function' &&
      wa.isVersionAtLeast('1.6') &&
      wa.BiometricManager
  );
}

/**
 * Applies Eitaa theme parameters and safe area insets to CSS variables.
 */
export function syncThemeAndViewportCssVars(): void {
  if (typeof document === 'undefined') return;
  const wa = getEitaaWebApp();
  const root = document.documentElement;

  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const scheme: 'light' | 'dark' =
    wa?.colorScheme === 'dark' || (!wa?.colorScheme && prefersDark)
      ? 'dark'
      : 'light';

  root.dataset.theme = scheme;
  root.style.colorScheme = scheme;

  const tp = wa?.themeParams;
  if (tp) {
    const entries: Array<[string, string | undefined]> = [
      ['--tg-theme-bg-color', tp.bg_color],
      ['--tg-theme-secondary-bg-color', tp.secondary_bg_color],
      ['--tg-theme-text-color', tp.text_color],
      ['--tg-theme-hint-color', tp.hint_color],
      ['--tg-theme-link-color', tp.link_color],
      ['--tg-theme-button-color', tp.button_color],
      ['--tg-theme-button-text-color', tp.button_text_color],
      ['--tg-theme-header-bg-color', tp.header_bg_color],
      ['--tg-theme-accent-text-color', tp.accent_text_color],
      ['--tg-theme-section-bg-color', tp.section_bg_color],
      ['--tg-theme-section-header-text-color', tp.section_header_text_color],
      ['--tg-theme-section-separator-color', tp.section_separator_color],
      ['--tg-theme-subtitle-text-color', tp.subtitle_text_color],
      ['--tg-theme-destructive-text-color', tp.destructive_text_color],
      ['--tg-theme-bottom-bar-bg-color', tp.bottom_bar_bg_color],
    ];
    for (const [varName, value] of entries) {
      if (value) {
        root.style.setProperty(varName, value);
      }
    }
  }

  if (isInsideEitaa()) {
    const bgColor =
      tp?.bg_color || (scheme === 'dark' ? '#0d1626' : '#ffffff');
    const headerColor =
      tp?.header_bg_color || tp?.bg_color || (scheme === 'dark' ? '#0d1626' : '#ffffff');
    const bottomBarColor =
      tp?.bottom_bar_bg_color || tp?.bg_color || (scheme === 'dark' ? '#0d1626' : '#ffffff');
    try {
      wa?.setHeaderColor?.(headerColor);
      wa?.setBackgroundColor?.(bgColor);
      wa?.setBottomBarColor?.(bottomBarColor);
    } catch {
      // Ignore unsupported color method errors on older WebViews
    }
  }

  if (wa?.viewportStableHeight && wa.viewportStableHeight > 0) {
    root.style.setProperty('--arj-viewport-stable-height', `${wa.viewportStableHeight}px`);
  }

  const safeTop =
    (wa?.safeAreaInset?.top ?? 0) + (wa?.contentSafeAreaInset?.top ?? 0);
  const safeBottom =
    (wa?.safeAreaInset?.bottom ?? 0) + (wa?.contentSafeAreaInset?.bottom ?? 0);
  root.style.setProperty('--arj-safe-top', `${safeTop}px`);
  root.style.setProperty('--arj-safe-bottom', `${safeBottom}px`);
}
