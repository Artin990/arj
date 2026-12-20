const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatToman(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return '۰ تومان';
  const formatted = Math.round(num).toLocaleString('en-US');
  return `${toPersianDigits(formatted)} تومان`;
}

export function formatPersianDate(isoDate: string | Date): string {
  try {
    const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return toPersianDigits(String(isoDate));
  }
}

export function getAppId(): string {
  return process.env.NEXT_PUBLIC_EITAA_APP_ID || 'arj_app';
}

export function getShortname(): string {
  return process.env.NEXT_PUBLIC_EITAA_SHORTNAME || 'arj';
}

/**
 * Builds an Eitaa deep link with mandatory encodeURIComponent for all parameters.
 */
export function buildStartAppLink(startParam: string, buttonText?: string): string {
  const appId = getAppId();
  const shortname = getShortname();
  const base = `https://eitaa.com/${appId}/${shortname}?startapp=${encodeURIComponent(startParam)}`;
  if (buttonText && buttonText.trim().length > 0) {
    return `${base}&btn=${encodeURIComponent(buttonText.trim())}`;
  }
  return base;
}

export function buildChannelPostLink(
  postId: string,
  buttonText = 'باز کردن محتوای ویژه'
): string {
  return buildStartAppLink(`p_${postId}`, buttonText);
}

export function buildCreatorLink(
  slug: string,
  buttonText = 'مشاهده صفحه در ارج'
): string {
  return buildStartAppLink(`c_${slug}`, buttonText);
}

/**
 * Phase 6 hook: affiliate referral link builder (`c_{slug}_ref_{uid}`).
 */
export function buildAffiliateCreatorLink(
  slug: string,
  referrerUid: number | string,
  buttonText = 'حمایت در ارج'
): string {
  return buildStartAppLink(`c_${slug}_ref_${referrerUid}`, buttonText);
}

/**
 * Builds an Eitaa share/url link with mandatory encodeURIComponent on both url and text.
 */
export function buildShareUrl(targetUrl: string, text: string): string {
  return `https://eitaa.com/share/url?url=${encodeURIComponent(targetUrl)}&text=${encodeURIComponent(text)}`;
}
