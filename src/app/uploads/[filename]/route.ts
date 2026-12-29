import fs from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import {
  getExtensionFromName,
  isAllowedAttachmentExtension,
  isAllowedVideoExtension,
} from '@/lib/validators';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { verifyMediaToken } from '@/lib/media-token';

export const dynamic = 'force-dynamic';

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  epub: 'application/epub+zip',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

async function isPublicCoverImage(relativeUrl: string): Promise<boolean> {
  const res = await query<{ id: string }>(
    `SELECT id FROM posts WHERE cover_image_url = $1 LIMIT 1`,
    [relativeUrl]
  );
  return (res.rowCount ?? 0) > 0;
}

async function userHasFileAccess(
  userId: string,
  filename: string,
  relativeUrl: string
): Promise<boolean> {
  // 1. Check if the user uploaded this file themselves
  const ownerUpload = await query<{ id: string }>(
    `SELECT id FROM uploaded_files WHERE filename = $1 AND user_id = $2 LIMIT 1`,
    [filename, userId]
  );
  if ((ownerUpload.rowCount ?? 0) > 0) {
    return true;
  }

  // 2. Check posts referencing this file in attachment_url, video_url, cover_image_url, or media_images
  const postRes = await query<{
    id: string;
    creator_id: string;
    access_type: 'free' | 'tier' | 'single';
    creator_owner_user_id: string;
    min_tier_price_toman: string | null;
  }>(
    `SELECT p.id, p.creator_id, p.access_type, c.owner_user_id AS creator_owner_user_id,
            mt.price_toman::bigint AS min_tier_price_toman
     FROM posts p
     JOIN creators c ON c.id = p.creator_id
     LEFT JOIN tiers mt ON mt.id = p.min_tier_id
     WHERE p.attachment_url = $1
        OR p.video_url = $1
        OR p.cover_image_url = $1
        OR p.media_images @> $2::jsonb
     LIMIT 5`,
    [relativeUrl, JSON.stringify([relativeUrl])]
  );

  for (const row of postRes.rows) {
    if (row.creator_owner_user_id === userId || row.access_type === 'free') {
      return true;
    }
    if (row.access_type === 'tier') {
      const subRes = await query<{ tier_price_toman: string }>(
        `SELECT t.price_toman::bigint AS tier_price_toman
         FROM subscriptions s
         JOIN tiers t ON t.id = s.tier_id
         WHERE s.user_id = $1 AND s.creator_id = $2
           AND s.status = 'active' AND s.expires_at > now()
         ORDER BY t.price_toman DESC
         LIMIT 1`,
        [userId, row.creator_id]
      );
      if ((subRes.rowCount ?? 0) > 0) {
        const userPrice = Number(subRes.rows[0].tier_price_toman);
        const minReq =
          row.min_tier_price_toman != null ? Number(row.min_tier_price_toman) : 0;
        if (userPrice >= minReq) {
          return true;
        }
      }
    } else if (row.access_type === 'single') {
      const unlockRes = await query<{ id: string }>(
        `SELECT id FROM post_unlocks WHERE user_id = $1 AND post_id = $2 LIMIT 1`,
        [userId, row.id]
      );
      if ((unlockRes.rowCount ?? 0) > 0) {
        return true;
      }
    }
  }

  return false;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_REGEX.test(filename) || filename.includes('..')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const ext = getExtensionFromName(filename);
  const allowed =
    Boolean(ext) &&
    (isAllowedAttachmentExtension(ext) || isAllowedVideoExtension(ext));
  if (!allowed || !ext) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const relativeUrl = `/uploads/${filename}`;

  // Fail-Closed Access Control:
  // 1) Signed short-lived media token (?uid=&exp=&sig=) minted only after entitlement check
  const sp = request.nextUrl.searchParams;
  const signedUserId = verifyMediaToken(
    filename,
    sp.get('uid'),
    sp.get('exp'),
    sp.get('sig')
  );

  let authorized = Boolean(signedUserId);

  // 2) Or Bearer JWT with verified DB entitlement
  if (!authorized && request.headers.get('authorization')?.startsWith('Bearer ')) {
    const auth = await requireAuth(request);
    if (auth.ok) {
      authorized = await userHasFileAccess(auth.user.id, filename, relativeUrl).catch(
        () => false
      );
    }
  }

  // 3) Public cover images referenced on a post are allowed for preview cards
  if (!authorized && filename.startsWith('cover-')) {
    authorized = await isPublicCoverImage(relativeUrl).catch(() => false);
  }

  if (!authorized) {
    return NextResponse.json(
      { code: 'UNAUTHORIZED', error: 'دسترسی به این فایل مجاز نیست.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const uploadDir = path.resolve(
    process.cwd(),
    process.env.UPLOAD_DIR || './uploads'
  );
  const filePath = path.join(uploadDir, filename);

  try {
    const stat = await fs.stat(filePath);
    const totalSize = stat.size;
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const rangeHeader = request.headers.get('range');

    const securityHeaders = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    };

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      const start = Math.max(0, parseInt(startStr, 10) || 0);
      const end = endStr
        ? Math.min(totalSize - 1, parseInt(endStr, 10))
        : Math.min(totalSize - 1, start + 2 * 1024 * 1024 - 1);

      if (start >= totalSize || end < start) {
        return new NextResponse(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${totalSize}` },
        });
      }

      const chunkSize = end - start + 1;
      const fh = await fs.open(filePath, 'r');
      try {
        const chunk = Buffer.alloc(chunkSize);
        await fh.read(chunk, 0, chunkSize, start);
        return new NextResponse(chunk, {
          status: 206,
          headers: {
            ...securityHeaders,
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Content-Length': String(chunkSize),
          },
        });
      } finally {
        await fh.close();
      }
    }

    const buffer = await fs.readFile(filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        ...securityHeaders,
        'Content-Length': String(totalSize),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
