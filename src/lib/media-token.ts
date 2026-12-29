import crypto from 'crypto';
import { getJwtSecret } from '@/lib/auth';

const DEFAULT_MEDIA_TTL_SECONDS = 3600;

function computeMediaSignature(
  filename: string,
  userId: string,
  exp: number
): string {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`media:${filename}:${userId}:${exp}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * Signs a local `/uploads/<filename>` URL with a short-lived HMAC token bound
 * to the entitled userId so <img>, <video>, and native downloadFile() work
 * without exposing raw unauthenticated file URLs.
 */
export function signMediaUrl(
  url: string | null | undefined,
  userId: string,
  ttlSeconds: number = DEFAULT_MEDIA_TTL_SECONDS
): string | null {
  if (!url) return null;
  if (!url.startsWith('/uploads/')) return url;

  const cleanPath = url.split('?')[0].split('#')[0];
  const filename = cleanPath.slice('/uploads/'.length);
  if (!filename || filename.includes('/') || filename.includes('..')) {
    return url;
  }

  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = computeMediaSignature(filename, userId, exp);
  const qs = new URLSearchParams({
    uid: userId,
    exp: String(exp),
    sig,
  });
  return `/uploads/${filename}?${qs.toString()}`;
}

export function verifyMediaToken(
  filename: string,
  uid: string | null,
  expStr: string | null,
  sig: string | null
): string | null {
  if (!uid || !expStr || !sig) return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  const expected = computeMediaSignature(filename, uid, exp);
  try {
    const bufA = Buffer.from(expected, 'hex');
    const bufB = Buffer.from(sig, 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return null;
    if (!crypto.timingSafeEqual(bufA, bufB)) return null;
    return uid;
  } catch {
    return null;
  }
}
