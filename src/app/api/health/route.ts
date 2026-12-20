import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const mode = process.env.REAL_GATEWAY_ENABLED === 'true' ? 'live' : 'review';

  try {
    await query('SELECT 1');
    return NextResponse.json({
      ok: true,
      db: 'connected',
      mode,
    });
  } catch (err) {
    console.error('[health] db check failed:', err);
    return NextResponse.json(
      {
        ok: false,
        db: 'disconnected',
        mode,
      },
      { status: 503 }
    );
  }
}
