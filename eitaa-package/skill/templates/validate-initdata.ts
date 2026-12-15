// Defensive initData validation. Copy to server/lib/validate-initdata.ts
// Detects the doc/telegram HMAC argument-order and decoded/raw ambiguity instead of guessing.
import crypto from 'node:crypto';

export type InitDataVariant = 'decoded-doc' | 'decoded-tg' | 'raw-doc' | 'raw-tg';

export type ValidateOk = {
  ok: true;
  variant: InitDataVariant;
  user?: {
    id: number;
    first_name: string;
    last_name?: string;
    language_code?: string;
    allows_write_to_pm?: boolean;
  };
  data: Record<string, string>;
  deviceId?: string;
};

export type ValidateFail = {
  ok: false;
  reason: 'missing_hash' | 'bad_signature' | 'missing_auth_date' | 'expired';
  variant?: InitDataVariant;
};

function hmacHex(payload: string, token: string, mode: 'doc' | 'tg'): string {
  const secret = mode === 'doc'
    ? crypto.createHmac('sha256', 'WebAppData').update(token).digest()
    : crypto.createHmac('sha256', token).update('WebAppData').digest();
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && ab.length > 0 && crypto.timingSafeEqual(ab, bb);
}

export function validateInitData(
  raw: string,
  appToken: string,
  opts: { maxAgeSec?: number; now?: number; variant?: InitDataVariant } = {},
): ValidateOk | ValidateFail {
  const { maxAgeSec = 3600, now = Math.floor(Date.now() / 1000), variant } = opts;

  if (!raw) return { ok: false, reason: 'missing_hash' };
  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash) return { ok: false, reason: 'missing_hash' };

  const decodedPairs = [...params.entries()]
    .filter(([k]) => k !== 'hash')
    .map(([k, v]) => `${k}=${v}`)
    .sort();

  const rawPairs = raw
    .split('&')
    .filter((p) => p.length > 0 && !p.startsWith('hash='))
    .sort();

  const candidates: Record<InitDataVariant, string> = {
    'decoded-doc': hmacHex(decodedPairs.join('\n'), appToken, 'doc'),
    'decoded-tg': hmacHex(decodedPairs.join('\n'), appToken, 'tg'),
    'raw-doc': hmacHex(rawPairs.join('\n'), appToken, 'doc'),
    'raw-tg': hmacHex(rawPairs.join('\n'), appToken, 'tg'),
  };

  const order = (variant ? [variant] : Object.keys(candidates)) as InitDataVariant[];
  let matched: InitDataVariant | null = null;
  for (const v of order) {
    if (safeEqualHex(candidates[v], hash)) { matched = v; break; }
  }
  if (!matched) {
    // Log a token prefix hash, never the token itself:
    // console.warn('initData signature mismatch', { prefix: hashify(appToken), calc: candidates['decoded-doc'] });
    return { ok: false, reason: 'bad_signature' };
  }

  const data = Object.fromEntries([...params.entries()].filter(([k]) => k !== 'hash'));
  const authDate = Number(data.auth_date);
  if (!Number.isFinite(authDate)) return { ok: false, reason: 'missing_auth_date', variant: matched };
  if (now - authDate > maxAgeSec) return { ok: false, reason: 'expired', variant: matched };

  let user: ValidateOk['user'];
  if (data.user) {
    try { user = JSON.parse(data.user); } catch { user = undefined; }
  }

  return { ok: true, variant: matched, user, data, deviceId: data.device_id };
}

// One-line Express/Hono handler sketch:
//
// app.post('/auth/eitaa', async (c) => {
//   const { initData } = await c.req.json();
//   const res = validateInitData(initData, process.env.EITAA_APP_TOKEN!);
//   if (!res.ok) return c.json({ error: res.reason }, 401);
//   const jwt = sign({ sub: res.user?.id, dev: res.deviceId }, process.env.JWT_SECRET!, '30d');
//   return c.json({ token: jwt, user: res.user });
// });
