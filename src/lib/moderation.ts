export type ModerationCategory =
  | 'adult_explicit'
  | 'gambling_fraud'
  | 'violence_illegal'
  | 'forbidden_commercial'
  | 'malicious_markup'
  | 'spam_anomaly';

export type ModerationSeverity = 'high' | 'medium' | 'low';

export interface ContentModerationResult {
  allowed: boolean;
  reasonCode?: string;
  category?: ModerationCategory;
  severity?: ModerationSeverity;
  message?: string;
  matchedRule?: string;
}

/**
 * Normalizes Persian/Arabic/Latin text to defeat common obfuscation tricks:
 * - Arabic/Persian letter variants (ي/ی, ك/ک, ة/ه, أ/إ/آ/ا)
 * - Zero-width characters, tatweel, diacritics
 * - Repeated characters (e.g. سسسکس -> سکس)
 * - Leetspeak digits in Latin tokens
 */
export function normalizeForModeration(input: string): {
  standard: string;
  compact: string;
} {
  let s = input.toLowerCase();

  // Persian/Arabic unification
  s = s
    .replace(/[\u064a\u0626\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0629/g, 'ه')
    .replace(/[\u0622\u0623\u0625\u0671]/g, 'ا')
    .replace(/\u0624/g, 'و');

  // Strip Arabic diacritics, tatweel, zero-width & control chars
  s = s.replace(/[\u064b-\u065f\u0670\u0640\u200b-\u200f\u202a-\u202e\ufeff]/g, '');

  // Collapse 3+ repeated characters to 1 (defeats پوووورن / سسسکس)
  s = s.replace(/(.)\1{2,}/g, '$1');

  // Compact version removes spaces/dots/dashes/underscores to catch spaced-out obfuscation (e.g. پ.و.ر.ن or س ک س)
  const compact = s
    .replace(/[\s._\-/*|+~`'"،,؛;:!?()\[\]{}]+/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/@/g, 'a');

  return { standard: s, compact };
}

interface ModerationRuleGroup {
  category: ModerationCategory;
  reasonCode: string;
  severity: ModerationSeverity;
  message: string;
  /** Matched against standard normalized text (word-aware or phrase) */
  phrases: string[];
  /** Matched against compact text (catches spaced/dotted obfuscation) */
  compactTokens?: string[];
  /** Regex patterns matched against raw or standard text */
  patterns?: RegExp[];
}

const MODERATION_RULES: ModerationRuleGroup[] = [
  {
    category: 'adult_explicit',
    reasonCode: 'ADULT_EXPLICIT_CONTENT',
    severity: 'high',
    message:
      'انتشار محتوای مستهجن، غیراخلاقی یا بزرگسال در ارج اکیداً ممنوع است.',
    phrases: [
      'پورن',
      'سکس',
      'سکسی',
      'مستهجن',
      'شهوانی',
      'فیلم سوپر',
      'فیلم سکسی',
      'عکس سکسی',
      'کلیپ سکسی',
      'لختی',
      'برهنگی',
      'اروتیک',
      'فاحشه',
      'صیغه یابی',
      'صیغه‌یابی',
      'اسکورت',
      'ماساژ هپی',
      'هپی اندینگ',
      'بزرگسالان +18',
      'فقط بالای 18',
      'محتوای +18',
      'محتوای ۱۸+',
      'فیلم ۱۸+',
      'porn',
      'pornhub',
      'xvideos',
      'xnxx',
      'xhamster',
      'onlyfans',
      'chaturbate',
      'redtube',
      'youporn',
      'brazzers',
      'hentai',
      'nsfw',
      'xxx',
      'nudes',
      'sex tape',
      'sextape',
      'camgirl',
      'escort',
      'erotic',
      'blowjob',
      'milf',
      'bdsm',
      'fetish',
    ],
    compactTokens: [
      'پورن',
      'مستهجن',
      'فیلمسوپر',
      'فیلمسکسی',
      'عکسسکسی',
      'pornhub',
      'xvideos',
      'xnxx',
      'onlyfans',
      'brazzers',
      'chaturbate',
      'xhamster',
      'redtube',
      'hentai',
    ],
    patterns: [
      /(?:^|[\s\W])(?:18\+|۱۸\+|\+18|\+۱۸)(?:$|[\s\W])/i,
      /\b(?:porn|nsfw|xxx|hentai|onlyfans|xvideos|xnxx)\b/i,
    ],
  },
  {
    category: 'violence_illegal',
    reasonCode: 'VIOLENCE_OR_ILLEGAL',
    severity: 'high',
    message:
      'محتوای مرتبط با خشونت، مواد مخدر، سلاح یا اعمال غیرقانونی مجاز نیست.',
    phrases: [
      'فروش اسلحه',
      'ساخت بمب',
      'مواد مخدر',
      'فروش شیشه',
      'فروش گل',
      'کوکائین',
      'هروئین',
      'خودکشی',
      'آموزش خودکشی',
      'فروش مدارک جعلی',
      'جعل سند',
      'هک اکانت',
      'فیشینگ',
      'درگاه جعلی',
      'فروش کارت بانکی',
      'حساب اجاره ای',
      'حساب اجاره‌ای',
      'پولشویی',
    ],
    compactTokens: ['فروشاسلحه', 'ساختبمب', 'درگاهجعلی', 'حساباجارهای', 'پولشویی'],
  },
  {
    category: 'gambling_fraud',
    reasonCode: 'GAMBLING_OR_SCAM',
    severity: 'high',
    message:
      'تبلیغ یا انتشار محتوای شرط‌بندی، قمار و قرعه‌کشی در ارج ممنوع است.',
    phrases: [
      'شرط‌بندی',
      'شرطبندی',
      'سایت شرط بندی',
      'انفجار',
      'بازی انفجار',
      'کازینو',
      'قمار',
      'قرعه‌کشی',
      'قرعه کشی',
      'پوکر آنلاین',
      'بت فوروارد',
      'وان ایکس بت',
      '1xbet',
      'betforward',
      'casino',
      'gambling',
    ],
    compactTokens: ['شرطبندی', 'بازیافجار', 'بازیانفجار', 'وانایکس‌بت', '1xbet', 'betforward'],
  },
  {
    category: 'forbidden_commercial',
    reasonCode: 'FORBIDDEN_CATEGORY',
    severity: 'medium',
    message:
      'موضوع محتوای واردشده در فهرست دسته‌بندی‌های غیرمجاز ارج قرار دارد.',
    phrases: [
      'vpn',
      'v2ray',
      'فیلترشکن',
      'وی پی ان',
      'پروکسی',
      'کانفیگ فیلترشکن',
      'سیگنال خرید',
      'سیگنال فروش',
      'سیگنال ارز',
      'سیگنال فارکس',
      'سیگنال طلا',
      'سیگنال بورس',
      'سیگنال کریپتو',
      'رمزارز',
      'ارز دیجیتال',
      'کریپتو',
      'بیتکوین',
      'تتر',
      'فارکس',
      'nft',
      'توکن',
      'صرافی ارز',
      'کیف پول ارز',
      'سفته‌بازی',
      'سفته بازی',
      'نوسان‌گیری طلا',
      'نوسان گیری طلا',
      'قیمت لحظه‌ای طلا',
      'قیمت لحظه ای دلار',
      'حواله خودرو',
      'وام فوری',
      'وام بانکی',
      'تسهیلات بانکی',
      'فروش وام',
      'سهام عدالت',
      'یارانه معیشتی',
      'کالابرگ',
      'جراحی زیبایی',
      'تزریق ژل',
      'تزریق بوتاکس',
      'خرید مدرک تحصیلی',
      'فروش مدرک تحصیلی',
      'قانون جذب',
      'دوره شکرگزاری',
      'طلسم',
      'دعانویسی',
      'فالگیری',
      'حرز',
      'تعویذ',
      'لباس زیر',
      'دخانیات',
      'فروش سیگار',
      'فروش ویپ',
      'قلیان',
      'کانون هواداران',
      'هواداری باشگاه',
      'سود تضمینی',
      'درآمد تضمینی',
      'تضمینی ۱۰۰%',
      'تضمینی 100%',
    ],
    compactTokens: [
      'فیلترشکن',
      'ویپیان',
      'ارزدیجیتال',
      'وامفوری',
      'وامبانکی',
      'تسهیلاتبانکی',
      'سهامعدالت',
      'جراحیزیبایی',
      'تزریقژل',
      'تزریقبوتاکس',
      'قانونجذب',
      'دعانویسی',
      'حرزوتعویذ',
      'لباسزیر',
      'سودتضمینی',
      'درامدتضمینی',
    ],
  },
  {
    category: 'malicious_markup',
    reasonCode: 'MALICIOUS_PAYLOAD',
    severity: 'high',
    message:
      'کدهای اجرایی، اسکریپت یا لینک‌های ناامن در متن مطلب مجاز نیستند.',
    phrases: [],
    patterns: [
      /<\s*script\b/i,
      /<\s*iframe\b/i,
      /<\s*object\b/i,
      /<\s*embed\b/i,
      /javascript\s*:/i,
      /vbscript\s*:/i,
      /data\s*:\s*text\/html/i,
      /\bon(?:error|load|click|mouseover|focus)\s*=/i,
      /https?:\/\/(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|rebrand\.ly|shorturl\.at|b2n\.ir|yun\.ir|zil\.ink|opizo\.com|rizy\.ir)\b/i,
    ],
  },
];

/**
 * Evaluates text (title + teaser + body + filenames) against ARJ's strict
 * anti-obscene, anti-illegal, anti-XSS, and anti-spam rules.
 */
export function evaluateContentSafety(rawText: string): ContentModerationResult {
  if (!rawText || !rawText.trim()) {
    return { allowed: true };
  }

  const { standard, compact } = normalizeForModeration(rawText);

  for (const rule of MODERATION_RULES) {
    if (rule.patterns) {
      for (const regex of rule.patterns) {
        if (regex.test(rawText) || regex.test(standard)) {
          return {
            allowed: false,
            reasonCode: rule.reasonCode,
            category: rule.category,
            severity: rule.severity,
            message: rule.message,
            matchedRule: regex.source.slice(0, 60),
          };
        }
      }
    }

    for (const phrase of rule.phrases) {
      const normPhrase = normalizeForModeration(phrase).standard;
      if (normPhrase && standard.includes(normPhrase)) {
        return {
          allowed: false,
          reasonCode: rule.reasonCode,
          category: rule.category,
          severity: rule.severity,
          message: rule.message,
          matchedRule: phrase,
        };
      }
    }

    if (rule.compactTokens) {
      for (const token of rule.compactTokens) {
        const normToken = normalizeForModeration(token).compact;
        if (normToken && compact.includes(normToken)) {
          return {
            allowed: false,
            reasonCode: rule.reasonCode,
            category: rule.category,
            severity: rule.severity,
            message: rule.message,
            matchedRule: token,
          };
        }
      }
    }
  }

  // Excessive external links spam check (>8 links in a single post)
  const linkMatches = rawText.match(/https?:\/\/[^\s)]+/gi);
  if (linkMatches && linkMatches.length > 8) {
    return {
      allowed: false,
      reasonCode: 'EXCESSIVE_LINKS_SPAM',
      category: 'spam_anomaly',
      severity: 'medium',
      message: 'تعداد لینک‌های خارجی در متن بیش از حد مجاز (حداکثر ۸ لینک) است.',
      matchedRule: `links:${linkMatches.length}`,
    };
  }

  return { allowed: true };
}
