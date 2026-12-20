import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Single-use replay protection: stores `counter:code` until window expires
const globalForTotp = globalThis as unknown as {
  __arjUsedTotp?: Map<string, number>;
};

function getUsedMap(): Map<string, number> {
  if (!globalForTotp.__arjUsedTotp) {
    globalForTotp.__arjUsedTotp = new Map();
  }
  return globalForTotp.__arjUsedTotp;
}

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(
  secretBase32: string,
  counter: number,
  digits = 6
): string {
  const key = decodeBase32(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter), 0);

  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

function timingSafeStrEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies a 6-digit RFC 6238 TOTP token with ±1 step drift tolerance (30s period)
 * and single-use replay protection.
 */
export function verifyTotpCode(
  secretBase32: string,
  rawToken: string,
  window = 1,
  periodSeconds = 30
): boolean {
  const token = rawToken.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(token)) return false;
  if (!secretBase32 || secretBase32 === 'CHANGE_ME') return false;

  const nowMs = Date.now();
  const currentCounter = Math.floor(nowMs / 1000 / periodSeconds);
  const used = getUsedMap();

  // Prune expired replay entries
  for (const [k, exp] of used.entries()) {
    if (exp < nowMs) used.delete(k);
  }

  for (let delta = -window; delta <= window; delta++) {
    const counter = currentCounter + delta;
    const expected = generateTotpCode(secretBase32, counter, 6);
    if (timingSafeStrEqual(expected, token)) {
      const replayKey = `${counter}:${token}`;
      if (used.has(replayKey)) {
        // Reject replayed OTP code within validity window
        return false;
      }
      used.set(replayKey, nowMs + (window + 2) * periodSeconds * 1000);
      return true;
    }
  }

  return false;
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountName: string;
  secretBase32: string;
}): string {
  const label = `${encodeURIComponent(params.issuer)}:${encodeURIComponent(
    params.accountName
  )}`;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(
    params.secretBase32
  )}&issuer=${encodeURIComponent(params.issuer)}&algorithm=SHA1&digits=6&period=30`;
}
