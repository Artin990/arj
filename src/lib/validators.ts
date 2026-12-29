import { z } from 'zod';
import { evaluateContentSafety } from '@/lib/moderation';

export const ALLOWED_CATEGORIES = [
  { id: 'design', label: 'طراحی و گرافیک' },
  { id: 'history', label: 'تاریخ و فرهنگ' },
  { id: 'cooking', label: 'آشپزی و شیرینی‌پزی' },
  { id: 'education', label: 'آموزش و مهارت' },
  { id: 'tech', label: 'فناوری و برنامه‌نویسی' },
  { id: 'literature', label: 'ادبیات و کتاب' },
  { id: 'art', label: 'هنر و موسیقی' },
  { id: 'podcast', label: 'پادکست و روایت' },
  { id: 'lifestyle', label: 'سبک زندگی سالم' },
] as const;

export const ALLOWED_CATEGORY_IDS = ALLOWED_CATEGORIES.map((c) => c.id);

export const POST_CONTENT_CATEGORIES = [
  { id: 'educational', label: 'آموزشی' },
  { id: 'shop', label: 'فروشگاهی و محصول' },
  { id: 'article', label: 'مقاله و تحلیل' },
  { id: 'podcast', label: 'صوتی و پادکست' },
  { id: 'recipe', label: 'دستورپخت و سبک زندگی' },
  { id: 'behind_scenes', label: 'پشت‌صحنه و اختصاصی' },
] as const;

export type PostContentCategory = (typeof POST_CONTENT_CATEGORIES)[number]['id'];

export const POST_CONTENT_CATEGORY_IDS = POST_CONTENT_CATEGORIES.map((c) => c.id);

export function getPostCategoryLabel(id: string): string {
  return (
    POST_CONTENT_CATEGORIES.find((c) => c.id === id)?.label || 'مقاله و تحلیل'
  );
}

const DEFAULT_CATEGORY_COVERS: Record<string, string> = {
  educational: '/images/covers/educational.svg',
  shop: '/images/covers/shop.svg',
  article: '/images/covers/article.svg',
  podcast: '/images/covers/podcast.svg',
  recipe: '/images/covers/recipe.svg',
  behind_scenes: '/images/covers/behind_scenes.svg',
};

export function getPostPreviewImage(
  coverImageUrl: string | null | undefined,
  contentCategory: string | null | undefined
): string {
  if (coverImageUrl && coverImageUrl.trim().length > 0) {
    return coverImageUrl;
  }
  return (
    DEFAULT_CATEGORY_COVERS[contentCategory || 'article'] ||
    '/images/covers/article.svg'
  );
}

export const ALLOWED_IMAGE_EXTS = ['png', 'jpg', 'webp'] as const;
export const ALLOWED_VIDEO_EXTS = ['mp4', 'webm'] as const;

export const ALLOWED_ATTACHMENT_EXTS = [
  'pdf',
  'mp3',
  'm4a',
  'png',
  'jpg',
  'webp',
  'epub',
] as const;

const BLOCKED_EXTS = ['apk', 'exe', 'zip', 'rar', '7z', 'bat', 'sh', 'msi', 'dmg'];

const URL_SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'is.gd',
  'cutt.ly',
  'rb.gy',
  'rebrand.ly',
  'shorturl.at',
  'b2n.ir',
  'yun.ir',
  'zil.ink',
  'opizo.com',
  'rizy.ir',
]);

export function containsForbiddenContent(text: string): boolean {
  return !evaluateContentSafety(text).allowed;
}

export function getExtensionFromName(name: string): string | null {
  const clean = name.split('?')[0].split('#')[0];
  const lastDot = clean.lastIndexOf('.');
  if (lastDot === -1 || lastDot === clean.length - 1) return null;
  return clean.slice(lastDot + 1).toLowerCase();
}

export function isAllowedImageExtension(ext: string | null): boolean {
  if (!ext) return false;
  return (ALLOWED_IMAGE_EXTS as readonly string[]).includes(ext);
}

export function isAllowedVideoExtension(ext: string | null): boolean {
  if (!ext) return false;
  return (ALLOWED_VIDEO_EXTS as readonly string[]).includes(ext);
}

export function isAllowedAttachmentExtension(ext: string | null): boolean {
  if (!ext) return false;
  if (BLOCKED_EXTS.includes(ext)) return false;
  return (ALLOWED_ATTACHMENT_EXTS as readonly string[]).includes(ext);
}

/**
 * Verifies actual file signature (magic bytes) so renamed executables/scripts/zips are rejected.
 */
export function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 8) return false;

  switch (ext) {
    case 'png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'jpg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'mp3':
      return (
        buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
      );
    case 'm4a':
    case 'mp4':
      return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'webm':
      return (
        buffer[0] === 0x1a &&
        buffer[1] === 0x45 &&
        buffer[2] === 0xdf &&
        buffer[3] === 0xa3
      );
    case 'epub': {
      // Must be ZIP header AND declare application/epub+zip mimetype (prevents arbitrary .zip/.apk)
      const isPk =
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        buffer[2] === 0x03 &&
        buffer[3] === 0x04;
      if (!isPk) return false;
      const head = buffer.subarray(0, Math.min(buffer.length, 128)).toString('ascii');
      return head.includes('application/epub+zip');
    }
    default:
      return false;
  }
}

export function validateCoverImageUrl(
  url: string
): { ok: true } | { ok: false; error: string } {
  const trimmed = url.trim();
  if (!trimmed) return { ok: true };

  if (trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..') || !/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
      return { ok: false, error: 'مسیر تصویر شاخص نامعتبر است.' };
    }
    const ext = getExtensionFromName(trimmed);
    if (!isAllowedImageExtension(ext)) {
      return { ok: false, error: 'تصویر شاخص فقط می‌تواند png، jpg یا webp باشد.' };
    }
    return { ok: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'نشانی تصویر شاخص معتبر نیست.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'نشانی تصویر شاخص باید با HTTPS باشد.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (URL_SHORTENER_HOSTS.has(host)) {
    return { ok: false, error: 'استفاده از کوتاه‌کننده لینک مجاز نیست.' };
  }

  const ext = getExtensionFromName(parsed.pathname);
  if (!isAllowedImageExtension(ext)) {
    return { ok: false, error: 'تصویر شاخص فقط می‌تواند png، jpg یا webp باشد.' };
  }

  return { ok: true };
}

export function validateVideoUrl(
  url: string
): { ok: true } | { ok: false; error: string } {
  const trimmed = url.trim();
  if (!trimmed) return { ok: true };

  if (trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..') || !/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
      return { ok: false, error: 'مسیر ویدیو نامعتبر است.' };
    }
    const ext = getExtensionFromName(trimmed);
    if (!isAllowedVideoExtension(ext)) {
      return { ok: false, error: 'ویدیو فقط با فرمت mp4 یا webm مجاز است.' };
    }
    return { ok: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'نشانی ویدیو معتبر نیست.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'نشانی ویدیو باید با HTTPS باشد.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (URL_SHORTENER_HOSTS.has(host)) {
    return { ok: false, error: 'استفاده از کوتاه‌کننده لینک مجاز نیست.' };
  }

  const ext = getExtensionFromName(parsed.pathname);
  if (!isAllowedVideoExtension(ext)) {
    return { ok: false, error: 'ویدیو فقط با فرمت mp4 یا webm مجاز است.' };
  }

  return { ok: true };
}

export function validateAttachmentUrl(url: string): { ok: true } | { ok: false; error: string } {
  const trimmed = url.trim();
  if (!trimmed) return { ok: true };

  // Same-origin uploaded file path
  if (trimmed.startsWith('/uploads/')) {
    const ext = getExtensionFromName(trimmed);
    if (!isAllowedAttachmentExtension(ext)) {
      return { ok: false, error: 'فرمت فایل پیوست مجاز نیست.' };
    }
    return { ok: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'نشانی پیوست معتبر نیست.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'نشانی پیوست باید با HTTPS باشد.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (URL_SHORTENER_HOSTS.has(host)) {
    return { ok: false, error: 'استفاده از کوتاه‌کننده لینک مجاز نیست.' };
  }

  const ext = getExtensionFromName(parsed.pathname);
  if (!isAllowedAttachmentExtension(ext)) {
    return {
      ok: false,
      error: 'تنها فرمت‌های pdf, mp3, m4a, png, jpg, webp, epub مجاز هستند.',
    };
  }

  return { ok: true };
}

export function validateEitaaChannelUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'eitaa.com' || parsed.hostname === 'www.eitaa.com') &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export const createCreatorSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(3, 'شناسه باید حداقل ۳ کاراکتر باشد.')
      .max(48)
      .regex(/^[a-z0-9-]+$/, 'شناسه فقط می‌تواند شامل حروف انگلیسی کوچک، عدد و خط تیره باشد.'),
    title: z.string().trim().min(2, 'عنوان کوتاه است.').max(80),
    bio: z.string().trim().max(300).optional().default(''),
    category: z.string().refine((val) => (ALLOWED_CATEGORY_IDS as readonly string[]).includes(val), {
      message: 'دسته‌بندی انتخاب‌شده مجاز نیست.',
    }),
    eitaaChannelUrl: z
      .string()
      .trim()
      .refine(validateEitaaChannelUrl, 'نشانی کانال باید با https://eitaa.com/ شروع شود.'),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'پذیرش قوانین محتوایی الزامی است.' }),
    }),
  })
  .refine(
    (data) =>
      !containsForbiddenContent(
        `${data.slug} ${data.title} ${data.bio} ${data.eitaaChannelUrl}`
      ),
    { message: 'محتوای واردشده در فهرست موضوعات غیرمجاز قرار دارد.' }
  );

export const updateCreatorSchema = z
  .object({
    title: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(300).optional(),
    category: z
      .string()
      .refine((val) => (ALLOWED_CATEGORY_IDS as readonly string[]).includes(val), {
        message: 'دسته‌بندی مجاز نیست.',
      })
      .optional(),
    eitaaChannelUrl: z
      .string()
      .trim()
      .refine(validateEitaaChannelUrl, 'نشانی کانال معتبر نیست.')
      .optional(),
  })
  .refine(
    (data) =>
      !containsForbiddenContent(
        `${data.title ?? ''} ${data.bio ?? ''} ${data.eitaaChannelUrl ?? ''}`
      ),
    { message: 'محتوای واردشده در فهرست موضوعات غیرمجاز قرار دارد.' }
  );

export const upsertTierSchema = z
  .object({
    id: z.string().uuid().optional(),
    title: z.string().trim().min(2).max(60),
    description: z.string().trim().max(240).optional().default(''),
    priceToman: z.number().int().min(10000).max(50000000),
    durationDays: z.number().int().min(7).max(365).optional().default(30),
    sortOrder: z.number().int().min(0).max(10).optional().default(0),
  })
  .refine(
    (data) => !containsForbiddenContent(`${data.title} ${data.description}`),
    { message: 'عنوان یا توضیحات سطح عضویت در فهرست موضوعات غیرمجاز قرار دارد.' }
  );

export const createPostSchema = z.object({
  title: z.string().trim().min(3).max(140),
  contentCategory: z
    .enum(['educational', 'shop', 'article', 'podcast', 'recipe', 'behind_scenes'])
    .optional()
    .default('article'),
  accessType: z.enum(['free', 'tier', 'single']),
  minTierId: z.string().uuid().nullable().optional(),
  singlePriceToman: z.number().int().min(10000).max(50000000).nullable().optional(),
  teaserMd: z.string().trim().min(5).max(400),
  bodyMd: z.string().trim().min(10).max(20000),
  coverImageUrl: z.string().trim().max(500).nullable().optional(),
  mediaImages: z.array(z.string().trim().max(500)).max(8).optional().default([]),
  videoUrl: z.string().trim().max(500).nullable().optional(),
  attachmentUrl: z.string().trim().max(500).nullable().optional(),
  attachmentName: z.string().trim().max(160).nullable().optional(),
  isScreenProtected: z.boolean().optional().default(true),
});

export const updateSettingsSchema = z
  .object({
    notifications_enabled: z.boolean().optional(),
    accept_consent: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.notifications_enabled !== undefined || data.accept_consent === true,
    { message: 'حداقل یک فیلد برای بروزرسانی الزامی است.' }
  );
