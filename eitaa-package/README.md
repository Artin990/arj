# پکیج برنامک‌سازی ایتا

همهٔ چیزی که برای ساخت، اعتبارسنجی و انتشار یک برنامک ایتا (و شرکت در رویداد برنامک‌سازی) لازم داری، در یک جا.

## شروع سریع

1. `eitaa-barnamak-playbook.md` را بخوان — بخش «۰) خلاصهٔ اجرایی» و «۴) الزامات فنی».
2. `skill/templates/miniapp-starter.html` را روی یک دامنهٔ HTTPS دیپلوی کن و آدرسش را در `@myminiapp_app` ثبت کن.
3. برای کد جدی: `skill/templates/eitaa.ts` + `useEitaaWebApp.ts` + `validate-initdata.ts` را در پروژه کپی کن.
4. قبل از ارسال، `skill/references/publishing-checklist.md` را تیک بزن.
5. همهٔ لینک‌های رسمی: `LINKS.md`.

## نصب اسکیل در Hermes

پوشهٔ `skill/` را کپی کن در:
```
%LOCALAPPDATA%\hermes\skills\web-development\eitaa-miniapp
```
و سشن را ری‌استارت کن. بررسی: `skill_view(name='eitaa-miniapp')`

## استفاده با هر عامل هوش مصنوعی دیگر

وابستگی به Hermes ندارد — مارک‌داون + تمپلیت TypeScript است. اول `skill/SKILL.md` را بده،
بعد رفرنسی که لازم دارد را.

## قوانین سختی که اگر رد شوند، انتشار رد می‌شود

- SDK فقط از `https://developer.eitaa.com/eitaa-web-app.js` — لوکال ممنوع.
- آدرس HTTPS بدون ریدایرکت.
- ورود فقط با `initData` و اعتبارسنجی سمت سرور (نه شمارهٔ تماس).
- حذف `X-Frame-Options` و `CSP frame-ancestors`.
- پیام خوش‌آمدگویی در اولین ورود.
- دکمهٔ بازگشت: در صفحات داخلی show، در صفحهٔ اصلی hide.

## وضعیت

- تاریخ تهیه: ۲۰ آذر ۱۴۰۵ / ۱۱ دسامبر ۲۰۲۶
- منابع: ۳۴ صفحهٔ `developer.eitaa.com` + آیین‌نامهٔ ۱۵ ماده‌ای رویداد
- والیدیتور initData با ۴ حالت امضا + پیلود دستکاری‌شده + حالت انقضا تست شده و پاس شده.
