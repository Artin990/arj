import crypto from 'crypto';

export interface ValidatedEitaaUser {
  id: number;
  first_name?: string;
  last_name?: string;
  allows_write_to_pm?: boolean;
}

export type HmacVariant = 'tg_decoded' | 'tg_raw' | 'doc_decoded' | 'doc_raw';

export type ValidateInitDataResult =
  | {
      ok: true;
      variant: HmacVariant;
      user: ValidatedEitaaUser;
      authDate: number;
      startParam: string | null;
      deviceId: string | null;
    }
  | {
      ok: false;
      code: 'MISSING_TOKEN' | 'INVALID_FORMAT' | 'INVALID_HASH' | 'AUTH_DATE_EXPIRED' | 'MISSING_USER';
      message: string;
    };

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function buildDecodedCheckString(params: URLSearchParams): string {
  const entries: Array<[string, string]> = [];
  params.forEach((value, key) => {
    if (key !== 'hash' && key !== 'signature') {
      entries.push([key, value]);
    }
  });
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.map(([k, v]) => `${k}=${v}`).join('\n');
}

function buildRawCheckString(rawInitData: string): string {
  const entries: Array<[string, string]> = [];
  for (const pair of rawInitData.split('&')) {
    if (!pair) continue;
    const eqIndex = pair.indexOf('=');
    const key = eqIndex === -1 ? pair : pair.slice(0, eqIndex);
    const value = eqIndex === -1 ? '' : pair.slice(eqIndex + 1);
    if (key !== 'hash' && key !== 'signature') {
      entries.push([key, value]);
    }
  }
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.map(([k, v]) => `${k}=${v}`).join('\n');
}

export function validateInitData(
  rawInitData: string,
  appToken: string = process.env.EITAA_APP_TOKEN || '',
  maxAgeSeconds: number = Number(process.env.AUTH_DATE_MAX_AGE_SECONDS || 3600)
): ValidateInitDataResult {
  if (!appToken || appToken === 'CHANGE_ME') {
    return {
      ok: false,
      code: 'MISSING_TOKEN',
      message: 'EITAA_APP_TOKEN is not configured on the server.',
    };
  }

  if (!rawInitData || typeof rawInitData !== 'string') {
    return {
      ok: false,
      code: 'INVALID_FORMAT',
      message: 'initData is empty.',
    };
  }

  const params = new URLSearchParams(rawInitData);
  const providedHash = params.get('hash');
  if (!providedHash) {
    return {
      ok: false,
      code: 'INVALID_FORMAT',
      message: 'Missing hash in initData.',
    };
  }

  // Official Eitaa docs: HMAC-SHA256(key="WebAppData", msg=appToken)
  const docSecret = crypto
    .createHmac('sha256', 'WebAppData')
    .update(appToken)
    .digest();

  // Telegram-derived libraries: HMAC-SHA256(key=appToken, msg="WebAppData")
  const tgSecret = crypto
    .createHmac('sha256', appToken)
    .update('WebAppData')
    .digest();

  const decodedCheckString = buildDecodedCheckString(params);
  const rawCheckString = buildRawCheckString(rawInitData);

  const candidates: Array<{ variant: HmacVariant; hash: string }> = [
    {
      variant: 'doc_decoded',
      hash: crypto.createHmac('sha256', docSecret).update(decodedCheckString).digest('hex'),
    },
    {
      variant: 'doc_raw',
      hash: crypto.createHmac('sha256', docSecret).update(rawCheckString).digest('hex'),
    },
    {
      variant: 'tg_decoded',
      hash: crypto.createHmac('sha256', tgSecret).update(decodedCheckString).digest('hex'),
    },
    {
      variant: 'tg_raw',
      hash: crypto.createHmac('sha256', tgSecret).update(rawCheckString).digest('hex'),
    },
  ];

  const matched = candidates.find((c) => timingSafeHexEqual(c.hash, providedHash));
  if (!matched) {
    const keys = Array.from(params.keys()).sort().join(',');
    console.warn(`[auth] initData HMAC mismatch: keys=${keys} tokenLen=${appToken.length} hashLen=${providedHash.length}`);
    return {
      ok: false,
      code: 'INVALID_HASH',
      message: 'Invalid initData signature.',
    };
  }

  console.info(`[auth] initData HMAC matched variant=${matched.variant}`);

  const authDateRaw = params.get('auth_date');
  const authDate = Number(authDateRaw);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    !Number.isFinite(authDate) ||
    authDate <= 0 ||
    authDate > nowSeconds + 60 ||
    nowSeconds - authDate > maxAgeSeconds
  ) {
    return {
      ok: false,
      code: 'AUTH_DATE_EXPIRED',
      message: 'نشست منقضی یا نامعتبر است. لطفاً برنامک را ببندید و دوباره باز کنید.',
    };
  }

  const userJson = params.get('user');
  if (!userJson) {
    return {
      ok: false,
      code: 'MISSING_USER',
      message: 'User payload is missing in initData.',
    };
  }

  try {
    const parsed = JSON.parse(userJson) as ValidatedEitaaUser;
    if (!parsed || typeof parsed.id !== 'number') {
      return {
        ok: false,
        code: 'MISSING_USER',
        message: 'Invalid user id in initData.',
      };
    }

    return {
      ok: true,
      variant: matched.variant,
      user: {
        id: parsed.id,
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        allows_write_to_pm: Boolean(parsed.allows_write_to_pm),
      },
      authDate,
      startParam: params.get('start_param') || null,
      deviceId: params.get('device_id') || null,
    };
  } catch {
    return {
      ok: false,
      code: 'MISSING_USER',
      message: 'Failed to parse user JSON.',
    };
  }
}
