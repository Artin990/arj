---
name: eitaa-miniapp
description: "Build, validate and ship Eitaa برنامکs."
version: 1.0.0
---

# Eitaa Mini-App (برنامک) Development

## When to Use

Trigger on any of: the user asks to build/host/debug an Eitaa برنامک; a repo contains
`eitaa-web-app.js` or `window.Eitaa.WebApp`; `initData` / `startapp` / `AppCenter` / `myminiapp_app`
turns up; work on the Eitaa برنامک‌سازی competition (rules, judging, submission); or any question
about Eitaa mini-app publishing requirements.

Eitaa's mini-app platform is a Telegram Mini Apps clone (same `--tg-*` CSS vars, same
`window.Eitaa.WebApp` shape) with Eitaa-specific auth, messaging and review rules.
Load `references/` files only when you need the exact signature or rule.

## Hard rules (violating any of these fails review)

1. Load the kit from the official URL, first script in `<head>`, never self-hosted:
   `<script src="https://developer.eitaa.com/eitaa-web-app.js"></script>`
2. Registered URL must be **HTTPS with no redirect** (no http→https, no www swap, no trailing-slash, no `/login` redirect).
3. Login **only** via signed `initData`, validated **server-side**. `initDataUnsafe` is display-only.
   Contact/phone auth as the primary login path = rejected.
4. Remove `X-Frame-Options: SAMEORIGIN` **and** `Content-Security-Policy: frame-ancestors 'self'`
   (web Eitaa loads you in an `<iframe>`; either header alone blanks the page).
5. Send a welcome message on first open or the app won't appear in the «برنامک‌ها» tab.
6. `BackButton.show()` on inner routes, `.hide()` on the root route.
7. Bot token stays server-side. Client only ever sees signed initData + your own session token.
8. Call `ready()` + `expand()` once auth/preload is done, else the loader spins until full load.
9. **Never use the Eitaa name or logo** — not in copy, icon, banner, username or shortname
   (`eitaa_helper_app` is banned too). Instant block, no warning.
10. **Ads are an Eitaa monopoly**: no third-party ad network, agency or ad SDK inside the app.
11. **Nowhere near money you don't control**: storing card data, crypto/price charts, VPN or
    filter-bypass, gambling — all banned outright. See `references/legal-terms.md`.
14. **No in-app chat at all** (contract art. 6: "قابلیت گفت‌وگوی درون‌برنامکی مجاز نیست") — no
    rooms, DMs, threaded comments, not even "chat with seller". Login must use initData only;
    a phone-number/contact form is an automatic reject (art. 12).
15. **Don't clone Eitaa** (ad-rules art. 4.12: "هم‌پوشانی کارکردی") — no messenger, file archive,
    contacts manager. Be a complement. Legal caveat: that clause sits under *advertising*
    prohibitions, so it bars ad eligibility, not publication — but art. 15 lets Eitaa delete
    anything it deems non-compliant, so treat overlap as fatal for the competition.
12. On any material change (data access, permissions, app nature) notify `@AppCenter_admin`
    **before** shipping it.
13. Login must complete as a **preload before the app renders**, not after a splash screen.

## Workflow

1. **Register** in the Eitaa app: `@myminiapp_app` → add app (username gets `_app` suffix) → generate token
   → add mini-app (shortname) → publish request (short + full description, category, horizontal banner,
   center icon, screenshots, review discount code).
2. **Scaffold**: web app + a small server for `/auth` (initData → your JWT) and `/notify` (sendMessage).
3. **Wrap the kit**: a typed `eitaa.ts` + `useWebApp()` hook that no-op outside Eitaa so the same
   build runs in a normal browser (needed for demos and local dev). See `templates/`.
4. **Auth**: `POST` raw `initData` to your server, validate HMAC, check `auth_date` freshness
   (≤1h) and bind `device_id` to the session. Start from `references/initdata-validation.md`.
5. **Build the core loop** with Eitaa-native mechanics (sendMessage, `start_param`, `share/url`,
   `?btn=`), not as decoration.
6. **Test in three environments before submitting**: Android (`chrome://inspect`, Enable WebView Debug),
   desktop (Settings → Advanced → Experimental → Enable webview inspecting), web (iframe).
7. **Submit** against `references/publishing-checklist.md`.

## Traps that silently break things

- **HMAC argument order is ambiguous in the docs.** Docs say `HMAC(key="WebAppData", msg=token)`;
  every Telegram-derived library does the reverse. Try both and log which validates — see
  `references/initdata-validation.md`.
- `setParams()` takes **snake_case** (`text_color`, `is_visible`, `has_shine_effect`); the objects
  expose camelCase properties (`button.textColor`). `setParams({textColor})` is a silent no-op.
- `MainButton.show()` hides the attach-menu button.
- `viewportHeight` is not for pinning bottom UI — use `viewportStableHeight` +
  `viewportChanged` with `isStateStable === true`.
- Iframe = third-party context: session cookies need `SameSite=None; Secure`, and some browsers
  partition storage. Treat the server as source of truth, not `localStorage`.
- `eitaayar.ir/api/app/verify` is **one-shot and expires in 60s** (20 req/s cap). It supplements
  your own validation; it is not your login.
- User id is up to 52 bits → `BIGINT`, never int32.
- `openLink()` only fires from a user gesture; payment gateways must open outside the WebView.
- Sample code in the official docs has bugs (`user.last_name` undefined, `\fa` typo, `user.username`
  not in `WebAppUser`, undocumented `WebView.postEvent`). Feature-detect everything.
- Legal page is not in the docs site at all: `eitaa.com/pg/terms/mini-apps` is the binding
  contract and it bans categories the tech docs never mention (crypto, VPN, ad networks,
  the Eitaa brand in your app name). No sitemap indexes it — check it by hand.
- Using a third-party AI model has hard thresholds: >200k monthly users means PII must be
  masked from the external model, >2M means 80% independence from it. Design for it early.

## References

- `references/sdk-api.md` — every field, object, method, event, param type.
- `references/legal-terms.md` — binding developer terms, banned categories, AI rules.
- `references/initdata-validation.md` — validation algorithm + Node/Python/PHP code, verify service.
- `references/publishing-checklist.md` — review requirements, assets, reject reasons.
- `references/competition-eitaa.md` — event rules, dates, scoring weights, prizes.
- `templates/eitaa.ts`, `templates/useEitaaWebApp.ts`, `templates/validate-initdata.ts`,
  `templates/miniapp-starter.html` — copy-paste starting points.
