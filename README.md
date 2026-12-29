# ارج (ARJ) — موتور درآمدزایی و باشگاه حامیان

برنامک تک‌دامنه‌ای (`https://app.arj.ir`) برای مدیریت باشگاه حامیان، درآمدزایی و کنترل دسترسی محتوای ویژه (مکمل کانال‌های ایتا) با Next.js 15، TypeScript، Tailwind CSS و PostgreSQL (`pg`).

## پیش‌نیازها روی سرور (VPS)
- Node.js 20+
- PostgreSQL 16 (با اکستنشن `pgcrypto`)
- Nginx به عنوان Reverse Proxy (بدون `X-Frame-Options` و با `Content-Security-Policy: frame-ancestors *`)

## راه‌اندازی پایگاه داده و اجرا روی VPS

1. ساخت پایگاه داده و کاربر در PostgreSQL:
```bash
sudo -u postgres psql -c "CREATE USER arj_user WITH PASSWORD 'STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE arj_db OWNER arj_user;"
```

2. تنظیم فایل محیطی:
```bash
cp .env.example .env
# مقدار DATABASE_URL، EITAA_APP_TOKEN و JWT_SECRET را در .env تنظیم کنید
```

3. نصب وابستگی‌ها، اجرای مهاجرت و داده اولیه:
```bash
npm install
npm run db:migrate
npm run db:seed
```

4. ساخت و اجرای نسخه تولید:
```bash
npm run build
npm run start
```

## نکات Nginx و الزامات امنیتی/حقوقی استقرار
- **میزبانی داخل کشور (بند ۱۱ قرارداد):** تمام پایگاه‌داده و فایل‌های حاوی داده‌های منتسب به هویت کاربران باید روی سرور داخل ایران میزبانی شود.
- **حذف `X-Frame-Options`:** هدر `X-Frame-Options` را در Nginx تنظیم **نکنید** (و در صورت وجود با `proxy_hide_header X-Frame-Options;` حذف کنید).
- **مسیر `/uploads/` (Fail-Closed):** فایل‌های بارگذاری‌شده **نباید** به‌صورت مستقیم و بدون کنترل دسترسی از طریق Nginx `alias` سرو شوند؛ این مسیر از طریق Route Handler اپلیکیشن با بررسی توکن امضاشده یا احراز هویت Bearer سرو می‌شود.
- **کلیدهای امنیتی اجباری:** مقادیر `JWT_SECRET` و `ADMIN_SESSION_SECRET` در محیط تولید (`NODE_ENV=production`) اجباری هستند و هیچ کلید پیش‌فرض ثابتی ندارند.
- **لایسنس فونت:** فونت رابط کاربری `Vazirmatn` (دارای مجوز آزاد SIL Open Font License 1.1) از طریق پکیج `vazirmatn` بارگذاری می‌شود.

## چک‌لیست تست ۳ محیطه

### ۱. مرورگر عادی (`?demo=1`)
- باز کردن `http://localhost:3000/?demo=1`
- بررسی لود ۳ سازنده دمو در تب «برگزیده‌ها» و Empty State در «اشتراک‌های من»
- بررسی Fail-Closed بودن API مطلب قفل‌شده (`/api/posts/:id` بدون `body_md` و `attachment_url`)
- اعمال کد تخفیف `REVIEW100` در `/checkout` ← فعال‌سازی فوری + نمایش `SupporterCard`
- باز کردن مطلب بازشده ← نمایش واترمارک `opacity: 0.06` و دکمه دریافت پیوست تکمیلی
- ساخت صفحه سازنده و انتشار مطلب در `/studio` ← بررسی کارت وضعیت سهمیه اعلان و لینک دکمه کانال
- تست حالت آفلاین (DevTools → Offline) ← نمایش بنر آفلاین و دکمه «تلاش مجدد»
- تست «بازنشانی داده‌های دمو» در `/settings`

### ۲. برنامک در ایتا اندروید / iOS
- بررسی Preload Auth بدون ورود شماره موبایل
- بررسی تطبیق رنگ‌ها با تم روشن و تاریک بومی (`--tg-theme-*` و `themeChanged`)
- بررسی `BackButton` و `SettingsButton` بومی
- بررسی `enableWindowSecure` هنگام مطالعه مطلب محافظت‌شده و `disableWindowSecure` هنگام خروج
- بررسی باز شدن لینک کانال با `openEitaaLink` و اشتراک‌گذاری با `share/url`

### ۳. ایتا وب (Iframe)
- اطمینان از عدم وجود خطای `X-Frame-Options` و لود صحیح در iframe (`frame-ancestors *`)
- بررسی عملکرد `safeDownloadFile` و دیالوگ‌های بومی
