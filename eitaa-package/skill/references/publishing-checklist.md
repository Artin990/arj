# Publishing & review checklist (Eitaa App Center)

## Where things happen

- `@myminiapp_app` in Eitaa = «برنامک من»: create app → token → mini-apps → publish request.
- App form: square image, name, username (`_app` appended automatically), bio, button title,
  button URL (HTTPS, no redirect).
- Mini-app form: name, `shortname` (`eitaa.com/{username_app}/{shortname}`), web app URL.
- Publish form: short description (card), category, full description, horizontal banner,
  App Center icon, screenshots → «ثبت درخواست انتشار».
- Nothing is public until a review request is submitted.

## Rejection reasons (from the official requirements page)

| area | rule |
|---|---|
| Auth | Login **only** via `initData`; server-side validation mandatory; `initDataUnsafe` never used for security decisions |
| Phone | Contact data as the primary login = rejected. Use `requestContact()` only for a genuine need and be ready to justify it |
| Welcome | A welcome message must be sent on the user's first visit |
| Multi-env | Must work identically on Android, desktop and web (appearance, login, navigation, payment) |
| Back button | `BackButton.show()` on inner pages, `hide()` on the root page |
| Payment | `openLink()` outside the WebView, called from a user gesture; e-namad (نماد اعتماد الکترونیک) required if you sell |
| Review coupon | A 100%-off discount code must be given to the review team, and the app needs a coupon field |
| Frame | No `X-Frame-Options: SAMEORIGIN`, no `Content-Security-Policy: frame-ancestors 'self'` |
| Content | Must be genuinely useful, or a beneficial/educational game — not a thin wrapper |
| Legal | Must accept the Eitaa developer rules |

## Pre-submit smoke test

1. Android via `chrome://inspect` (Settings → tap version number → hold → release → hold →
   Enable WebView Debug): console clean, no 404s, no mixed content.
2. Desktop: Settings → Advanced → Experimental → Enable webview inspecting → right-click → Inspect.
3. Web Eitaa: works inside the iframe — this is where frame headers bite.
4. Cold start in each env: `ready()` fires, the loader disappears, theme is right in light **and** dark.
5. Back navigation walks history; the root route hides the button.
6. Session survives a full app close and reopen.
7. Empty state, offline state and quota-failure state all render something useful.
8. Coupon field present and the review code works end-to-end.
9. `?startapp=...` and `?btn=...` deep links open the right screen.
10. Icon/banner/screenshots uploaded at the right aspect ratios (horizontal banner, square icon).

## Assets to prepare once

- Square app icon (high resolution), horizontal banner, 3–6 screenshots per environment,
  a 2-minute screen recording, short description (card) + full description (capabilities).
- A test account plus seed data, so the reviewer sees a populated app on first open.

## After publishing

- Updating the web app = deploy files; if the URL or permissions change, update the App Center
  settings too, otherwise the published entry points nowhere.
