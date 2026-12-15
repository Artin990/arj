# ARJ — Final Autonomous Spec-Driven Blueprint (v1.2 — VPS + PostgreSQL)

> **Instructions for the Coding Agent:**
> You are building **«ارج» (Arj)** — an Eitaa Mini-App (برنامک ایتا) acting as a monetization, supporter club management, and protected VIP content access engine complementing Eitaa channels.
> Read this entire document before writing any code. Execute **Phase 0 through Phase 5** sequentially and autonomously. Do **NOT** skip verification steps. After completing each phase, run typecheck (`npx tsc --noEmit`), lint, build (`npm run build`), and smoke tests. Fix all errors before proceeding to the next phase. **Phase 6** is reserved for the 48-hour Qom finals and must only be scaffolded with clean extension hooks unless explicitly requested.

---

# PART 1: SYSTEM RULES & HARD CONSTRAINTS (AGENTS.md)

## 1.1 Brand Identity & Legal Red Lines (Non-Negotiable)
* **Brand Name:** `ارج` (Arj)
* **App ID:** `arj_app` | **Shortname:** `arj` | **Single-Origin Domain:** `https://app.arj.ir`
* **No Eitaa Branding (Clause 13):** Never use the word "Eitaa" / "ایتا" or its logo in the brand name, icon, banner, app ID, or shortname.
* **Product Positioning (Clause 4.12 — Anti-Overlap):** Position strictly as *"موتور درآمدزایی، مدیریت باشگاه حامیان و کنترل دسترسی محتوای ویژه (مکمل کانال‌های ایتا)"*. **NEVER** use terms like "آرشیو فایل" (file archive), "گاوصندوق فایل" (file vault), or "فضای ابری". Attachments (PDF/audio) are strictly optional supplementary materials attached to VIP posts.
* **Zero In-App Chat:** Never build comments, replies, DMs, or in-app messaging. Creator contact must strictly use `openEitaaLink` pointing to their Eitaa channel/ID.
* **Zero Phone/OTP Login:** Authentication is strictly Preload via `window.Eitaa.WebApp.initData` (plus `?demo=1` fallback for regular browsers).
* **Content Blacklist Enforcement:** Creator onboarding requires accepting content terms and choosing from an allowlist of categories. Block forbidden categories (crypto, financial signals, VPN, raffles/gambling, gold/forex speculation, loans, pseudoscience, lingerie).
* **Safe Attachments Only:** Only allow HTTPS URLs or uploaded files with extensions `pdf, mp3, m4a, png, jpg, webp, epub`. Block `.apk`, `.exe`, `.zip`, and URL shorteners.
* **No Card Data / No 3rd-Party Ads:** Never store/log bank card numbers. Never include third-party ad SDKs.
* **Enamad & Seller Verification Compliance (Clause 14):** In the Review/MVP build (`REAL_GATEWAY_ENABLED=false`), **DO NOT** display a fake payment gateway or an incomplete paid checkout as a live payment flow. The official review/test path is strictly the 100% discount coupon (`REVIEW100`). Any sandbox confirmation endpoint must be strictly gated behind `SANDBOX_MODE=true` and clearly labeled as Dev/Test only.

## 1.2 Eitaa SDK & WebView Technical Rules
1. **Script Loading:** Load `https://developer.eitaa.com/eitaa-web-app.js` as the **very first `<script>` inside `<head>`**. Never self-host it.
2. **Iframe & Headers:** Remove `X-Frame-Options` completely and set `Content-Security-Policy: frame-ancestors *` on app routes. Zero redirects (`http→https`, `www`, trailing slash).
3. **Extended `eitaa.ts` + Mandatory Feature-Detection:**
   * Extend TypeScript definitions for `enableWindowSecure`, `disableWindowSecure`, `downloadFile`, `isVersionAtLeast`, and `BiometricManager`.
   * Always guard calls: `if (typeof wa?.enableWindowSecure === 'function') wa.enableWindowSecure()`.
   * For `BiometricManager` (Phase 6), require BOTH `wa?.isVersionAtLeast?.('1.6')` AND `Boolean(wa?.BiometricManager)`.
   * Provide safe No-Op fallbacks when running outside Eitaa (`?demo=1`).
4. **Preserve User Gesture for `openLink()`:**
   * **NEVER** call `openLink(invoiceUrl, { try_browser: true })` after an `await fetch(...)`.
   * Use a **2-step checkout**: Step 1 calls `POST /api/checkout` and stores `invoiceUrl` in React state. Step 2 renders a confirmation button (`انتقال به درگاه پرداخت`) whose synchronous `onClick` handler directly calls `openLink(invoiceUrl, { try_browser: true })`.
5. **URL Encoding (`encodeURIComponent`):**
   * Every Persian parameter in `?startapp=...&btn=...` and `share/url` MUST use `encodeURIComponent()`.
   * Example:
     ```ts
     const channelLink = `https://eitaa.com/arj_app/arj?startapp=${encodeURIComponent(`p_${postId}`)}&btn=${encodeURIComponent('باز کردن محتوای ویژه')}`;
     ```
6. **MainButton Params:** Always use `snake_case`: `MainButton.setParams({ text, text_color, color, is_visible, is_active })`.
7. **Auth & Session Management:**
   * Server validates all 4 HMAC variants (`doc`/`tg` × `decoded`/`raw`) using `crypto.timingSafeEqual` and logs the matched variant.
   * `auth_date` max age: **3600 seconds (60 minutes)**. Return `401` with `{ code: 'AUTH_DATE_EXPIRED' }` if expired.
   * Issue a **30-day JWT** bound to `device_id`. Store in memory (and `sessionStorage` if available) and send via `Authorization: Bearer <token>`.
   * On `401 AUTH_DATE_EXPIRED`, do **NOT** retry in a loop; call `showAlert(...)` instructing the user to reopen the mini-app and offer `close()`.
8. **Fail-Closed Entitlements:** Never send `body_md` or `attachment_url` in API responses for locked posts. Never rely on CSS hiding.
9. **3 Mandatory UI States (Publishing Checklist):**
   * **Empty State:** Seeded demo data on home + clear CTA in empty user tabs (e.g., "اشتراک‌های من").
   * **Offline State:** Global `online`/`offline` listener + fetch network-error handler showing a clean offline banner/screen with a `تلاش مجدد` (Retry) button.
   * **Quota-Failure State:** Handle `sendMessage` quota/rate-limit gracefully without blocking welcome flow or post publishing. In `/studio`, return `notification_status: 'sent' | 'partial' | 'quota_exceeded'` and render a status card with an instant `share/url` button.
10. **Native RTL & Theme UX:**
    * `dir="rtl"`, `lang="fa"`, `Vazirmatn` font, Persian digits in UI, min touch target `44×44px`.
    * Bind all colors to `--tg-theme-bg-color`, `--tg-theme-secondary-bg-color`, `--tg-theme-text-color`, `--tg-theme-hint-color`, `--tg-theme-button-color` + listen to `themeChanged`.
    * Bottom bars anchored via `viewportStableHeight`, `viewportChanged` (`isStateStable === true`), and `safeAreaInset` / `contentSafeAreaInset`.
    * Replace browser `alert()`/`confirm()` with `showAlert`, `showConfirm`, `showPopup`.

---

# PART 2: TECHNICAL SPECIFICATION (SPEC.md)

## 2.1 Tech Stack & Infrastructure (VPS + PostgreSQL)
* **Framework:** Next.js 15 (App Router) + TypeScript + Tailwind CSS (Single-origin deployment on VPS behind Nginx)
* **Database:** Standard PostgreSQL 16 on VPS via `pg` (`Pool`) using `DATABASE_URL`. **DO NOT use Supabase SDK.**
* **DB Scripts:** Provide `npm run db:migrate` (executes `db/schema.sql`) and `npm run db:seed` (executes `db/seed.sql` idempotently).
* **File Uploads:** Store allowed supplementary attachments on local disk at `process.env.UPLOAD_DIR` (default `./uploads`), enforce `MAX_UPLOAD_SIZE_MB` (20MB), and serve/reference them via same-origin HTTPS path `/uploads/<safe-filename>`.
* **Auth:** `jsonwebtoken` (30-day HS256 JWT) + Node `crypto` (HMAC-SHA256)
* **Validation:** `zod`

## 2.2 Environment Variables (`.env.example`)
```env
NODE_ENV=development
PORT=3000
NEXT_PUBLIC_APP_URL=https://app.arj.ir
NEXT_PUBLIC_EITAA_APP_ID=arj_app
NEXT_PUBLIC_EITAA_SHORTNAME=arj

DATABASE_URL="postgresql://arj_user:CHANGE_ME@127.0.0.1:5432/arj_db"

EITAA_APP_TOKEN="CHANGE_ME"
JWT_SECRET="CHANGE_ME_64_CHAR_HEX"
JWT_EXPIRES_IN="30d"
AUTH_DATE_MAX_AGE_SECONDS=3600

REAL_GATEWAY_ENABLED=false
NEXT_PUBLIC_REAL_GATEWAY_ENABLED=false
SANDBOX_MODE=false

NEXT_PUBLIC_ENABLE_DEMO=true
REVIEW_COUPON_CODE="REVIEW100"

UPLOAD_DIR="./uploads"
MAX_UPLOAD_SIZE_MB=20
```

## 2.3 Directory Structure
```text
├── AGENTS.md                    # Copy of Part 1 rules
├── next.config.ts               # Headers (no X-Frame-Options, CSP frame-ancestors *)
├── db/
│   ├── schema.sql               # Exact 9 tables + indexes
│   ├── seed.sql                 # 3 demo creators + tiers + posts + REVIEW100 coupon
│   └── run-sql.ts               # Runner for db:migrate & db:seed via pg
├── src/
│   ├── lib/
│   │   ├── db.ts                # PostgreSQL Pool (pg)
│   │   ├── eitaa.ts             # Extended Eitaa SDK wrapper + Feature-Detection + No-Op demo
│   │   ├── validate-initdata.ts # 4-variant HMAC + 3600s auth_date check
│   │   ├── auth.ts              # 30-day JWT sign/verify + requireAuth
│   │   ├── eitaa-api.ts         # Server-side sendMessage with quota handling
│   │   ├── validators.ts        # Zod schemas, category allowlist, safe attachment check
│   │   └── format.ts            # Persian digits, Toman formatting, URL builders
│   ├── components/
│   │   ├── AppShell.tsx         # Preload Auth, Theme/Viewport sync, Offline banner, SettingsButton
│   │   ├── WatermarkLayer.tsx   # Dynamic opacity:0.06 pointer-events:none user ID watermark
│   │   ├── OfflineBanner.tsx    # Offline state UI + Retry
│   │   ├── EmptyState.tsx       # Reusable empty state with CTA
│   │   └── SupporterCard.tsx    # Shareable supporter card post-checkout
│   ├── app/
│   │   ├── layout.tsx           # dir="rtl", eitaa-web-app.js first in <head>, Vazirmatn
│   │   ├── globals.css          # --tg-theme-* CSS variables
│   │   ├── page.tsx             # / (Explore + My Subscriptions + Studio switch)
│   │   ├── c/[slug]/page.tsx    # /c/:slug (Creator page)
│   │   ├── p/[postId]/page.tsx  # /p/:postId (Protected reader + enableWindowSecure)
│   │   ├── checkout/page.tsx    # /checkout (Coupon REVIEW100 + 2-step openLink)
│   │   ├── studio/page.tsx      # /studio (Creator studio + link builder + quota status)
│   │   ├── settings/page.tsx    # /settings (Notifications toggle + demo reset)
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── auth/eitaa/route.ts
│   │       ├── explore/route.ts
│   │       ├── creators/route.ts
│   │       ├── creators/[slugOrId]/route.ts
│   │       ├── creators/[slugOrId]/tiers/route.ts
│   │       ├── creators/[slugOrId]/posts/route.ts
│   │       ├── posts/[id]/route.ts
│   │       ├── posts/[id]/like/route.ts
│   │       ├── coupons/validate/route.ts
│   │       ├── checkout/route.ts
│   │       ├── payments/sandbox/confirm/route.ts
│   │       ├── uploads/route.ts
│   │       ├── me/settings/route.ts
│   │       └── demo/reset/route.ts
```

## 2.4 Database Schema (`db/schema.sql`)
Implement these exact 9 tables in PostgreSQL (with `CREATE TABLE IF NOT EXISTS` and `pgcrypto` for `gen_random_uuid()`):
1. `users`: `id (UUID PK DEFAULT gen_random_uuid())`, `eitaa_user_id (BIGINT UNIQUE NOT NULL)`, `first_name (TEXT)`, `last_name (TEXT)`, `allows_write_to_pm (BOOLEAN DEFAULT false)`, `notifications_enabled (BOOLEAN DEFAULT true)`, `welcomed_at (TIMESTAMPTZ)`, `last_device_id (TEXT)`, `created_at (TIMESTAMPTZ DEFAULT now())`
2. `creators`: `id (UUID PK DEFAULT gen_random_uuid())`, `owner_user_id (UUID FK users)`, `slug (TEXT UNIQUE NOT NULL)`, `title (TEXT NOT NULL)`, `bio (TEXT)`, `category (TEXT NOT NULL)`, `eitaa_channel_url (TEXT NOT NULL)`, `avatar_url (TEXT)`, `accepted_terms_at (TIMESTAMPTZ NOT NULL)`, `created_at (TIMESTAMPTZ DEFAULT now())`
3. `tiers`: `id (UUID PK DEFAULT gen_random_uuid())`, `creator_id (UUID FK creators ON DELETE CASCADE)`, `title (TEXT NOT NULL)`, `description (TEXT)`, `price_toman (BIGINT NOT NULL)`, `duration_days (INT DEFAULT 30)`, `sort_order (INT DEFAULT 0)`, `is_active (BOOLEAN DEFAULT true)`
4. `posts`: `id (UUID PK DEFAULT gen_random_uuid())`, `creator_id (UUID FK creators ON DELETE CASCADE)`, `access_type (TEXT CHECK IN ('free','tier','single'))`, `min_tier_id (UUID FK tiers NULL)`, `single_price_toman (BIGINT NULL)`, `title (TEXT NOT NULL)`, `teaser_md (TEXT NOT NULL)`, `body_md (TEXT NOT NULL)`, `attachment_url (TEXT NULL)`, `attachment_name (TEXT NULL)`, `is_screen_protected (BOOLEAN DEFAULT true)`, `likes_count (INT DEFAULT 0)`, `created_at (TIMESTAMPTZ DEFAULT now())`
5. `subscriptions`: `id (UUID PK DEFAULT gen_random_uuid())`, `user_id (UUID FK users)`, `creator_id (UUID FK creators)`, `tier_id (UUID FK tiers)`, `starts_at (TIMESTAMPTZ NOT NULL)`, `expires_at (TIMESTAMPTZ NOT NULL)`, `status (TEXT CHECK IN ('active','expired','cancelled'))`
6. `post_unlocks`: `id (UUID PK DEFAULT gen_random_uuid())`, `user_id (UUID FK users)`, `post_id (UUID FK posts)`, `order_id (UUID FK orders)`, `created_at (TIMESTAMPTZ DEFAULT now())`, `UNIQUE(user_id, post_id)`
7. `coupons`: `id (UUID PK DEFAULT gen_random_uuid())`, `code (TEXT UNIQUE NOT NULL)`, `creator_id (UUID FK creators NULL)`, `discount_percent (INT CHECK 1..100)`, `max_uses (INT NOT NULL)`, `used_count (INT DEFAULT 0)`, `expires_at (TIMESTAMPTZ NULL)`, `is_active (BOOLEAN DEFAULT true)`
8. `orders`: `id (UUID PK DEFAULT gen_random_uuid())`, `user_id (UUID FK users)`, `creator_id (UUID FK creators)`, `target_type (TEXT CHECK IN ('tier','post','tip'))`, `target_id (UUID NULL)`, `gross_amount_toman (BIGINT NOT NULL)`, `discount_amount_toman (BIGINT DEFAULT 0)`, `net_amount_toman (BIGINT NOT NULL)`, `coupon_code (TEXT NULL)`, `status (TEXT CHECK IN ('pending','paid','failed'))`, `gateway_ref (TEXT NULL)`, `created_at (TIMESTAMPTZ DEFAULT now())`
9. `analytics_events`: `id (BIGSERIAL PK)`, `user_id (UUID NULL)`, `event_name (TEXT NOT NULL)`, `meta_json (JSONB DEFAULT '{}')`, `created_at (TIMESTAMPTZ DEFAULT now())`

## 2.5 API Contracts
| Endpoint | Method | Auth | Behavior & Response |
| :--- | :--- | :--- | :--- |
| `/api/health` | GET | Public | `{ ok: true, db: 'connected', mode: 'review' \| 'live' }` |
| `/api/auth/eitaa` | POST | Public | Body: `{ initData, deviceId, demo?: boolean }`. Validates 4 HMAC variants + `auth_date <= 3600s`. Returns `{ token, user, startParam }` or `401 { code: 'AUTH_DATE_EXPIRED' }`. Async welcome `sendMessage` if `welcomed_at IS NULL && allows_write_to_pm`. |
| `/api/explore` | GET | Bearer | Returns `{ creators, mySubscriptions, myCreator }`. |
| `/api/creators/:slug` | GET | Bearer | Returns `{ creator, tiers, posts, activeSubscription }`. **Fail-closed:** `posts` items omit `body_md` and `attachment_url`. |
| `/api/creators` | POST | Bearer | Validates allowlisted category & `acceptedTerms: true`. Creates creator profile. |
| `/api/creators/:id` | PATCH | Bearer | Owner-only update of creator profile. |
| `/api/creators/:id/tiers` | POST | Bearer | Owner-only create/update tier (max 3 active tiers). |
| `/api/creators/:id/posts` | POST | Bearer | Owner-only publish post. Validates safe attachment URL/ext. Async `sendMessage` to eligible supporters. Returns `{ post, channelLink, notification_status: 'sent' \| 'partial' \| 'quota_exceeded' }`. |
| `/api/uploads` | POST | Bearer | Multipart upload to `UPLOAD_DIR` (strictly `pdf, mp3, m4a, png, jpg, webp, epub`, max `MAX_UPLOAD_SIZE_MB`). Returns `{ url: '/uploads/...', fileName }`. |
| `/api/posts/:id` | GET | Bearer | **Fail-closed entitlement check.** Returns `{ post, unlocked: boolean }`. Only includes `body_md` & `attachment_url` when `unlocked === true`. |
| `/api/posts/:id/like` | POST | Bearer | Increments `likes_count`. Returns `{ likes_count }`. |
| `/api/coupons/validate` | POST | Bearer | Body: `{ code, grossAmount, creatorId }`. Returns `{ valid, discountPercent, discountAmount, netAmount }`. |
| `/api/checkout` | POST | Bearer | Body: `{ creatorId, targetType, targetId, amount?, couponCode? }`. If `netAmount === 0` (`REVIEW100`), activates immediately and returns `{ status: 'paid', order, supporterCard }`. If `netAmount > 0` and `REAL_GATEWAY_ENABLED !== 'true'`, returns `400 { code: 'REVIEW_MODE_COUPON_ONLY', message: '...' }`. If `REAL_GATEWAY_ENABLED === 'true'`, returns `{ status: 'pending', orderId, invoiceUrl }`. |
| `/api/payments/sandbox/confirm` | POST | Bearer | Only active if `SANDBOX_MODE === 'true'`. Otherwise returns `404`. |
| `/api/me/settings` | PATCH | Bearer | Body: `{ notifications_enabled: boolean }`. Updates user preference. |
| `/api/demo/reset` | POST | Bearer | Resets current user's demo subscriptions/unlocks/orders for reviewer re-testing. |

---

# PART 3: AUTONOMOUS EXECUTION PHASES (PLAN.md)

## Phase 0: Foundation, Headers, SDK Wrapper & PostgreSQL Setup
1. Initialize Next.js (App Router) + TypeScript + Tailwind CSS project.
2. Configure `next.config.ts` to remove `X-Frame-Options` and set `Content-Security-Policy: frame-ancestors *`.
3. Configure `src/app/layout.tsx` (`dir="rtl"`, `lang="fa"`, `Vazirmatn` font, `https://developer.eitaa.com/eitaa-web-app.js` as the **first** `<script>` in `<head>`) and `src/app/globals.css` bound to `--tg-theme-*`.
4. Implement `src/lib/eitaa.ts` with extended types (`enableWindowSecure`, `disableWindowSecure`, `downloadFile`, `isVersionAtLeast`, `BiometricManager`), safe Feature-Detection wrappers, `snake_case` `MainButton.setParams`, `encodeURIComponent` URL builders, and No-Op `?demo=1` fallback.
5. Create `db/schema.sql`, `db/seed.sql` (3 realistic creators: «استودیو طراحی رابط», «پادکست تاریخ معاصر», «کارگاه آشپزی حرفه‌ای», each with 2 tiers, 1 free post, 2 protected VIP posts, 1 HTTPS PDF attachment, plus `REVIEW100` coupon with `max_uses=1000`), `db/run-sql.ts`, `src/lib/db.ts` (using `pg`), and `package.json` scripts `db:migrate` & `db:seed`.
6. Create `GET /api/health` and `.env.example`.
* **DoD:** `npx tsc --noEmit` & `npm run build` pass with 0 errors.

## Phase 1: Preload Auth, 30-Day JWT, Session Handling & Deep-Link Router
1. Implement `src/lib/validate-initdata.ts` (4 HMAC variants with `timingSafeEqual`, log matched variant, `auth_date <= 3600s`).
2. Implement `src/lib/auth.ts` (30-day JWT bound to `device_id` + `requireAuth`).
3. Implement `src/lib/eitaa-api.ts` (non-blocking `sendMessage` with quota-error detection, no retry storms).
4. Implement `POST /api/auth/eitaa` (real `initData` + `?demo=1`, `401 AUTH_DATE_EXPIRED`, one-time welcome message).
5. Build `src/components/AppShell.tsx` (Preload auth, Bearer token storage, `401` interceptor with `showAlert` + `close()` on expired, `ready()`, `expand()`, `themeChanged`, `viewportChanged`, `SettingsButton` → `/settings`, `start_param` routing).
* **DoD:** `npx tsc --noEmit` & `npm run build` pass.

## Phase 2: Supporter Experience & Protected Reader (Fail-Closed)
1. Implement `GET /api/explore`, `GET /api/creators/:slug` (omit `body_md`/`attachment_url`), `GET /api/posts/:id` (Fail-closed), `POST /api/posts/:id/like`.
2. Build `/` (tabs: «برگزیده‌ها», «اشتراک‌های من» + «پنل سازنده» switch; `BackButton.hide()`, `MainButton.hide()`).
3. Build `/c/[slug]` (cover, bio, `openEitaaLink` to channel, tiers, tip button, post list, `share/url` with `encodeURIComponent`).
4. Build `/p/[postId]` & `WatermarkLayer.tsx` (locked teaser vs unlocked protected reader with `safeEnableWindowSecure()`/`safeDisableWindowSecure()`, dynamic `opacity:0.06` watermark with `eitaa_user_id`, `safeDownloadFile()` for attachments, single-click like).
* **DoD:** Locked post API never leaks `body_md`; `tsc` & `build` pass.

## Phase 3: Membership Engine, `REVIEW100` Coupon & User-Gesture-Safe Checkout
1. Implement `POST /api/coupons/validate`, `POST /api/checkout`, and gated `POST /api/payments/sandbox/confirm` (`SANDBOX_MODE=true` only).
2. Build `/checkout` & `SupporterCard.tsx`:
   * Coupon input (`REVIEW100` → `0` Toman → immediate activation + `safeHaptic('success')`).
   * Review mode (`NEXT_PUBLIC_REAL_GATEWAY_ENABLED !== 'true'`): clearly show Rial gateway opens post-Enamad and highlight `REVIEW100` (zero fake live gateway).
   * Live mode: 2-step User-Gesture-safe flow (`invoiceUrl` fetched in Step 1; synchronous `onClick` in Step 2 calls `openLink(invoiceUrl, { try_browser: true })`).
   * Success view: `SupporterCard` with `share/url` (`encodeURIComponent`).
* **DoD:** `tsc` & `build` pass.

## Phase 4: Creator Studio (`/studio`), Channel Link Builder & Settings (`/settings`)
1. Implement `src/lib/validators.ts` (allowlisted categories, safe attachment extensions, block shorteners) and `POST /api/uploads` (saves to `UPLOAD_DIR`).
2. Implement `POST /api/creators`, `PATCH /api/creators/:id`, `POST /api/creators/:id/tiers`, `POST /api/creators/:id/posts` (returns `channelLink` + `notification_status`), `PATCH /api/me/settings`, `POST /api/demo/reset`.
3. Build `/studio` (creator onboarding with terms + allowlist, up to 3 tiers, post publisher with `encodeURIComponent` channel button link, non-blocking **Quota-Failure State** status card with instant `share/url`).
4. Build `/settings` (clear toggle «دریافت اعلان‌های ایتایی», active subscriptions, rules, «بازنشانی داده‌های دمو»).
* **DoD:** `tsc` & `build` pass.

## Phase 5: Resilience (3 Mandatory UI States), Polish & Final Audit
1. Implement `OfflineBanner.tsx` and wire global `online`/`offline` + fetch error recovery with Retry button.
2. Audit **Empty State**, **Offline State**, and **Quota-Failure State** across all routes.
3. Audit UX: Persian digits, `44×44px` touch targets, `safeAreaInset`, zero `window.alert`/`window.confirm`, `BackButton`/`MainButton` lifecycle, `analytics_events` logging.
4. Write `README.md` with VPS PostgreSQL setup (`db:migrate`, `db:seed`) and 3-environment testing checklist.
* **DoD:** `npx tsc --noEmit`, `npm run lint`, and `npm run build` all pass with 0 errors.

## Phase 6: Qom 48-Hour Finals (P1 — Extension Hooks Only)
Keep modular extension points for: affiliate links (`c_{slug}_ref_{uid}`), `BiometricManager` (`isVersionAtLeast('1.6')` + fallback), `showScanQrPopup`, MRR dashboard & 3-day expiry cron, and live gateway webhook post-Enamad.

---

# PART 4: FINAL AUTONOMOUS KICKOFF PROMPT (Copy & Paste to Agent)

```text
Read ARJ_SPEC_DRIVEN_PLAN.md completely. It is our single source of truth (AGENTS.md + SPEC.md + PLAN.md).
Execute Phases 0, 1, 2, 3, 4, and 5 sequentially and autonomously.

Strict Rules:
1. Follow every Hard Constraint in Part 1 without exception (brand «ارج» / arj_app, no Eitaa branding, no file-archive wording, no in-app chat, no phone login, no fake live gateway, Feature-Detection on enableWindowSecure, 2-step User-Gesture-safe openLink, encodeURIComponent on all Persian URL params, 3 mandatory UI states).
2. Infrastructure: Standard PostgreSQL on VPS via `pg` (`DATABASE_URL`). Do NOT use Supabase SDK. Provide `npm run db:migrate` and `npm run db:seed`, and store allowed uploads in `UPLOAD_DIR` served at `/uploads/...`.
3. After each phase, run `npx tsc --noEmit` and `npm run build` and fix every error before moving to the next phase.
4. Do not stop to ask questions; use `.env.example` and safe defaults so the app builds cleanly and works out of the box in `?demo=1` mode.
5. When Phase 5 is complete, output a concise summary of created files, verification results, and the exact commands to run migrate, seed, and start on VPS.
```