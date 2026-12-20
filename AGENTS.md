# ARJ (ارج) — System Rules & Hard Constraints (AGENTS.md)

## 1. Brand Identity & Legal Red Lines (Non-Negotiable)
- **Brand Name:** `ارج` (Arj)
- **App ID:** `arj_app` | **Shortname:** `arj` | **Single-Origin Domain:** `https://app.arj.ir`
- **No Eitaa Branding (Clause 13):** Never use "Eitaa" / "ایتا" or its logo in the brand name, icon, banner, app ID, or shortname.
- **Product Positioning (Clause 4.12 — Anti-Overlap):** Position strictly as *"موتور درآمدزایی، مدیریت باشگاه حامیان و کنترل دسترسی محتوای ویژه (مکمل کانال‌های ایتا)"*. NEVER use terms like "آرشیو فایل", "گاوصندوق فایل", or "فضای ابری".
- **Zero In-App Chat:** Never build comments, replies, DMs, or in-app messaging. Creator contact must strictly use `openEitaaLink` pointing to their channel/ID.
- **Zero Phone/OTP Login:** Authentication is strictly Preload via `window.Eitaa.WebApp.initData` (plus `?demo=1` fallback for regular browsers).
- **Content Blacklist Enforcement:** Creator onboarding requires accepting content terms and choosing from an allowlist of categories. Block forbidden categories (crypto, financial signals, VPN, raffles/gambling, gold/forex speculation, loans, pseudoscience, lingerie).
- **Safe Attachments Only:** Only allow HTTPS URLs or uploaded files with extensions `pdf, mp3, m4a, png, jpg, webp, epub`. Block `.apk`, `.exe`, `.zip`, and URL shorteners.
- **No Card Data / No 3rd-Party Ads:** Never store/log bank card numbers. Never include third-party ad SDKs.
- **Enamad & Seller Verification Compliance (Clause 14):** In Review/MVP build (`REAL_GATEWAY_ENABLED=false`), DO NOT display a fake payment gateway or incomplete paid checkout as a live payment flow. Official review/test path is strictly the 100% discount coupon (`REVIEW100`). Any sandbox confirmation endpoint is gated behind `SANDBOX_MODE=true`.

## 2. Eitaa SDK & WebView Technical Rules
1. Load `https://developer.eitaa.com/eitaa-web-app.js` as the very first `<script>` inside `<head>`. Never self-host it.
2. Remove `X-Frame-Options` completely and set `Content-Security-Policy: frame-ancestors *`. Zero redirects.
3. Feature-detect `enableWindowSecure`, `disableWindowSecure`, `downloadFile`, `isVersionAtLeast`, and `BiometricManager`.
4. Preserve User Gesture for `openLink()`: never call `openLink()` after an `await fetch(...)`. Use a 2-step checkout.
5. Apply `encodeURIComponent()` on every Persian URL parameter in `?startapp=...&btn=...` and `share/url`.
6. Always use `snake_case` in `MainButton.setParams({ text, text_color, color, is_visible, is_active })`.
7. Validate all 4 HMAC variants (`doc`/`tg` × `decoded`/`raw`) using `crypto.timingSafeEqual`; enforce `auth_date <= 3600s`; issue 30-day JWT bound to `device_id`.
8. Fail-closed entitlements: never send `body_md` or `attachment_url` in API responses for locked posts.
9. Implement all 3 mandatory UI states: Empty State, Offline State, and Quota-Failure State.
10. Native RTL (`dir="rtl"`, `lang="fa"`, `Vazirmatn`, Persian digits, `44×44px` touch targets, `--tg-theme-*` CSS variables, `safeAreaInset`, native dialogs via `showAlert`/`showConfirm`/`showPopup`).
