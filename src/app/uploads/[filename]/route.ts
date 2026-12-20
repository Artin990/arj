import fs from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import {
  getExtensionFromName,
  isAllowedAttachmentExtension,
  isAllowedVideoExtension,
} from '@/lib/validators';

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
      'Cache-Control': 'private, max-age=3600',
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
