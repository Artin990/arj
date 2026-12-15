// React hook: theme, viewport, safe area, main button, back button.
// Copy to src/hooks/useEitaaWebApp.ts
import { useEffect, useRef, useState } from 'react';
import { getWebApp, isInEitaa, type EitaaInitData, syncBackButton } from '../lib/eitaa';

type State = {
  ready: boolean;
  inEitaa: boolean;
  initData?: EitaaInitData;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string>;
  viewportHeight: number;
  viewportStableHeight: number;
};

export function useEitaaWebApp() {
  const [state, setState] = useState<State>({
    ready: false,
    inEitaa: false,
    colorScheme: 'light',
    themeParams: {},
    viewportHeight: 0,
    viewportStableHeight: 0,
  });

  useEffect(() => {
    const wa = getWebApp();
    if (!wa) return;

    const read = () => ({
      colorScheme: (wa.colorScheme ?? 'light') as 'light' | 'dark',
      themeParams: wa.themeParams ?? {},
      viewportHeight: wa.viewportHeight ?? 0,
      viewportStableHeight: wa.viewportStableHeight ?? 0,
    });

    setState((s) => ({
      ...s, ready: true, inEitaa: isInEitaa(), initData: wa.initDataUnsafe, ...read(),
    }));

    const sync = () => setState((s) => ({ ...s, ...read() }));
    wa.onEvent('themeChanged', sync);
    wa.onEvent('viewportChanged', sync);
    wa.onEvent('activated', sync);
    return () => {
      wa.offEvent('themeChanged', sync);
      wa.offEvent('viewportChanged', sync);
      wa.offEvent('activated', sync);
    };
  }, []);

  return state;
}

/** Bottom button bound to a screen's lifetime. */
export function useMainButton(opts: {
  text: string;
  onClick: () => void;
  show?: boolean;
  disabled?: boolean;
  loading?: boolean;
  secondary?: boolean;
}) {
  const { text, onClick, show = true, disabled = false, loading = false, secondary = false } = opts;
  const cb = useRef(onClick);
  cb.current = onClick;

  useEffect(() => {
    const wa = getWebApp();
    if (!wa) return;
    const btn = secondary ? wa.SecondaryButton : wa.MainButton;
    const handler = () => cb.current();

    // setParams is snake_case; camelCase here is a silent no-op.
    btn.setParams({ text, is_visible: show, is_active: !disabled });
    btn.onClick(handler);
    if (show) btn.show();
    else btn.hide();

    return () => {
      btn.offClick(handler);
      btn.hide();
    };
  }, [text, show, disabled, secondary]);

  useEffect(() => {
    const wa = getWebApp();
    if (!wa) return;
    const btn = secondary ? wa.SecondaryButton : wa.MainButton;
    if (loading) btn.showProgress(true);
    else btn.hideProgress();
  }, [loading, secondary]);
}

/** Back button for the router: isRoot=true hides it. */
export function useBackButton(isRoot: boolean, onBack: () => void) {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => syncBackButton(isRoot, () => cb.current()), [isRoot]);
}
