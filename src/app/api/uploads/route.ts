import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { query } from '@/lib/db';
import { signMediaUrl } from '@/lib/media-token';
import {
  getExtensionFromName,
  isAllowedAttachmentExtension,
  isAllowedImageExtension,
  isAllowedVideoExtension,
  verifyMagicBytes,
} from '@/lib/validators';
import { evaluateContentSafety } from '@/lib/moderation';
import { logModerationEvent } from '@/lib/moderation-server';
import { getClientIp } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

function sanitizeOriginalName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const kind =
      request.nextUrl.searchParams.get('kind') ||
      String(formData.get('kind') || 'attachment');

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { code: 'FILE_REQUIRED', error: 'فایلی انتخاب نشده است.' },
        { status: 400 }
      );
    }

    const rawExt = getExtensionFromName(file.name);
    const normalizedExt = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const ip = getClientIp(request);

    const fileNameSafety = evaluateContentSafety(file.name);
    if (!fileNameSafety.allowed) {
      await logModerationEvent({
        userId: auth.user.id,
        source: 'upload',
        action: 'blocked',
        reasonCode: fileNameSafety.reasonCode || 'UNSAFE_FILENAME',
        severity: fileNameSafety.severity || 'high',
        matchedCategory: fileNameSafety.category || 'adult_explicit',
        excerpt: file.name,
        ipAddress: ip,
        meta: { kind, matchedRule: fileNameSafety.matchedRule },
      });
      return NextResponse.json(
        {
          code: 'UNSAFE_FILE',
          error:
            fileNameSafety.message ||
            'نام یا محتوای فایل با قوانین امنیتی ارج مغایرت دارد.',
        },
        { status: 400 }
      );
    }

    if (kind === 'cover' || kind === 'gallery') {
      if (!isAllowedImageExtension(normalizedExt)) {
        return NextResponse.json(
          {
            code: 'INVALID_IMAGE_EXTENSION',
            error: 'تصویر فقط با فرمت png، jpg یا webp مجاز است.',
          },
          { status: 400 }
        );
      }
    } else if (kind === 'video') {
      if (!isAllowedVideoExtension(normalizedExt)) {
        return NextResponse.json(
          {
            code: 'INVALID_VIDEO_EXTENSION',
            error: 'ویدیو فقط با فرمت mp4 یا webm مجاز است.',
          },
          { status: 400 }
        );
      }
    } else if (!isAllowedAttachmentExtension(normalizedExt)) {
      return NextResponse.json(
        {
          code: 'INVALID_EXTENSION',
          error: 'تنها فرمت‌های pdf, mp3, m4a, png, jpg, webp, epub مجاز هستند.',
        },
        { status: 400 }
      );
    }

    const maxMb =
      kind === 'cover' || kind === 'gallery'
        ? 5
        : kind === 'video'
        ? Number(process.env.MAX_VIDEO_UPLOAD_SIZE_MB || 50)
        : Number(process.env.MAX_UPLOAD_SIZE_MB || 20);
    const maxBytes = maxMb * 1024 * 1024;
    if (file.size === 0 || file.size > maxBytes) {
      return NextResponse.json(
        {
          code: 'FILE_TOO_LARGE',
          error: `حجم فایل باید کمتر از ${maxMb} مگابایت باشد.`,
        },
        { status: 400 }
      );
    }

    // Per-user storage quota enforcement (prevents disk exhaustion)
    const userQuotaMb = Number(process.env.MAX_USER_UPLOAD_QUOTA_MB || 200);
    const userQuotaBytes = userQuotaMb * 1024 * 1024;
    const quotaRes = await query<{ total_bytes: string }>(
      `SELECT COALESCE(SUM(size_bytes), 0)::text AS total_bytes
       FROM uploaded_files
       WHERE user_id = $1`,
      [auth.user.id]
    );
    const usedBytes = Number(quotaRes.rows[0]?.total_bytes || 0);
    if (usedBytes + file.size > userQuotaBytes) {
      return NextResponse.json(
        {
          code: 'STORAGE_QUOTA_EXCEEDED',
          error: `سقف فضای بارگذاری شما (${userQuotaMb} مگابایت) تکمیل شده است.`,
        },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Security: verify actual magic bytes against extension (prevents renamed exe/apk/svg/html)
    if (!normalizedExt || !verifyMagicBytes(buffer, normalizedExt)) {
      await logModerationEvent({
        userId: auth.user.id,
        source: 'upload',
        action: 'blocked',
        reasonCode: 'INVALID_FILE_SIGNATURE',
        severity: 'high',
        matchedCategory: 'malicious_markup',
        excerpt: file.name,
        ipAddress: ip,
        meta: { kind, declaredExt: normalizedExt },
      });
      return NextResponse.json(
        {
          code: 'INVALID_FILE_SIGNATURE',
          error: 'محتوای فایل با پسوند آن هم‌خوانی ندارد و به دلایل امنیتی رد شد.',
        },
        { status: 400 }
      );
    }

    const uploadDir = path.resolve(
      process.cwd(),
      process.env.UPLOAD_DIR || './uploads'
    );
    await fs.mkdir(uploadDir, { recursive: true });

    const prefix =
      kind === 'cover'
        ? 'cover'
        : kind === 'gallery'
        ? 'img'
        : kind === 'video'
        ? 'vid'
        : 'att';
    const safeFileName = `${prefix}-${Date.now()}-${crypto
      .randomBytes(8)
      .toString('hex')}.${normalizedExt}`;
    const targetPath = path.join(uploadDir, safeFileName);

    await fs.writeFile(targetPath, buffer);

    await query(
      `INSERT INTO uploaded_files (user_id, filename, kind, size_bytes)
       VALUES ($1, $2, $3, $4)`,
      [auth.user.id, safeFileName, kind, buffer.length]
    );

    const rawUrl = `/uploads/${safeFileName}`;
    return NextResponse.json({
      url: rawUrl,
      previewUrl: signMediaUrl(rawUrl, auth.user.id),
      fileName: sanitizeOriginalName(file.name),
      kind,
    });
  } catch (err) {
    console.error('[api/uploads] POST error:', err);
    return NextResponse.json(
      { code: 'UPLOAD_FAILED', error: 'خطا در بارگذاری فایل.' },
      { status: 500 }
    );
  }
}
