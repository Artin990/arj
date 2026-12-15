// Typed wrapper around window.Eitaa.WebApp that no-ops outside Eitaa.
// Copy to src/lib/eitaa.ts

type Cb<T = void> = (value: T) => void;

export type EitaaUser = {
  id: number;
  first_name: string;
  last_name?: string;
  language_code?: string;
  allows_write_to_pm?: boolean;
};

export type EitaaInitData = {
  query_id?: string;
  user?: EitaaUser;
  chat_type?: string;
  chat_instance?: string;
  start_param?: string;
  auth_date: string;
  device_id?: string;
  hash: string;
};

export type BackButtonLike = {
  isVisible: boolean;
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
};

export type BottomButton = {
  text: string;
  color: string;
  textColor: string;
  isVisible: boolean;
  isActive: boolean;
  isProgressVisible: boolean;
  setText(text: string): void;
  setParams(p: Partial<{
    text: string; color: string; text_color: string; is_active: boolean;
    is_visible: boolean; position: 'left' | 'right' | 'top' | 'bottom';
    has_shine_effect: boolean;
  }>): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
  show(): void;
  hide(): void;
  enable(): void;
  disable(): void;
  showProgress(leaveActive?: boolean): void;
  hideProgress(): void;
};

export type EitaaWebApp = {
  initData: string;
  initDataUnsafe: EitaaInitData & Record<string, unknown>;
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string>;
  isExpanded: boolean;
  isActive: boolean;
  isFullscreen: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  safeAreaInset: { top: number; right: number; bottom: number; left: number };
  contentSafeAreaInset: { top: number; right: number; bottom: number; left: number };
  MainButton: BottomButton;
  SecondaryButton: BottomButton;
  BackButton: BackButtonLike;
  SettingsButton: BackButtonLike;
  HapticFeedback: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
    selectionChanged(): void;
  };
  isVersionAtLeast(v: string): boolean;
  ready(): void;
  expand(): void;
  close(): void;
  enableClosingConfirmation(): void;
  disableClosingConfirmation(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor(color: string): void;
  openLink(url: string, opts?: { try_instant_view?: boolean; try_browser?: boolean }): void;
  openEitaaLink(url: string): void;
  showAlert(message: string, cb?: () => void): void;
  showConfirm(message: string, cb?: Cb<boolean>): void;
  showPopup(
    params: { title?: string; message: string; buttons?: { id?: string; type?: string; text?: string }[] },
    cb?: Cb<string | null>,
  ): void;
  requestContact(cb?: (sent: boolean, data?: string) => void): void;
  requestWriteAccess(cb?: Cb<boolean>): void;
  downloadFile(params: { url: string; file_name: string }): void;
  onEvent(type: string, handler: (payload?: unknown) => void): void;
  offEvent(type: string, handler: (payload?: unknown) => void): void;
};

declare global {
  interface Window { Eitaa?: { WebApp?: EitaaWebApp } }
}

export const getWebApp = (): EitaaWebApp | undefined =>
  typeof window === 'undefined' ? undefined : window.Eitaa?.WebApp;

export const isInEitaa = (): boolean => {
  const wa = getWebApp();
  return !!wa && wa.initData !== '' && wa.initData !== undefined;
};

/** ready() + expand(): call once, after auth/preload. */
export function boot(): void {
  const wa = getWebApp();
  if (!wa) return;
  wa.ready();
  wa.expand();
}

/** Route-aware back button (required for review). Returns an unsubscribe fn. */
export function syncBackButton(isRoot: boolean, onBack: () => void): () => void {
  const wa = getWebApp();
  if (!wa) return () => {};
  if (isRoot) {
    wa.BackButton.hide();
    return () => {};
  }
  wa.BackButton.onClick(onBack);
  wa.BackButton.show();
  return () => wa.BackButton.offClick(onBack);
}

/** Share text/link inside Eitaa without closing the app. */
export function share(text: string, url?: string): void {
  const base = 'https://eitaa.com/share/url';
  const q = url
    ? `?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
    : `?url=${encodeURIComponent(text)}`;
  const wa = getWebApp();
  if (wa) wa.openEitaaLink(base + q);
  else window.open(base + q, '_blank');
}

/** Payment: must be a real user gesture and must leave the WebView. */
export function openPayment(invoiceUrl: string): void {
  const wa = getWebApp();
  if (wa) wa.openLink(invoiceUrl, { try_browser: true });
  else window.open(invoiceUrl, '_blank');
}
