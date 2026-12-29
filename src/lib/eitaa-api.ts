export type SendMessageOutcome = 'sent' | 'quota_exceeded' | 'skipped' | 'failed';
export type NotificationBatchStatus = 'sent' | 'partial' | 'quota_exceeded';

/**
 * Non-blocking server-side message sender with quota/rate-limit detection.
 * Never retries in a loop (zero retry storms).
 */
export async function sendEitaaMessage(
  eitaaUserId: number,
  text: string
): Promise<SendMessageOutcome> {
  const token = process.env.EITAA_APP_TOKEN;
  if (!token || token === 'CHANGE_ME') {
    return 'skipped';
  }

  const baseUrl = (
    process.env.EITAA_API_BASE_URL || 'https://eitaayar.ir/api/app'
  ).replace(/\/$/, '');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${baseUrl}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        chat_id: eitaaUserId,
        text,
      }),
      signal: controller.signal,
    });

    if (res.status === 429) {
      console.warn('[eitaa-api] sendMessage quota/rate limit reached (429)');
      return 'quota_exceeded';
    }

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error_code?: number;
      description?: string;
    } | null;

    if (res.ok && data?.ok !== false) {
      return 'sent';
    }

    const desc = (data?.description || '').toLowerCase();
    if (
      data?.error_code === 429 ||
      desc.includes('quota') ||
      desc.includes('too many') ||
      desc.includes('rate')
    ) {
      console.warn('[eitaa-api] sendMessage quota exceeded:', data?.description);
      return 'quota_exceeded';
    }

    console.warn('[eitaa-api] sendMessage non-ok response:', res.status, data?.description);
    return 'failed';
  } catch (err) {
    console.warn('[eitaa-api] sendMessage error:', err);
    return 'failed';
  } finally {
    clearTimeout(timeout);
  }
}

export async function notifySupportersOfNewPost(params: {
  creatorTitle: string;
  postTitle: string;
  channelLink: string;
  supporterEitaaIds: number[];
}): Promise<NotificationBatchStatus> {
  const { creatorTitle, postTitle, channelLink, supporterEitaaIds } = params;
  if (supporterEitaaIds.length === 0) {
    return 'sent';
  }

  const token = process.env.EITAA_APP_TOKEN;
  if (!token || token === 'CHANGE_ME') {
    // In demo/review without a live bot token, report quota_exceeded so Studio shows the safe share card
    return 'quota_exceeded';
  }

  let sentCount = 0;
  let quotaHit = false;

  const message = `مطلب ویژه جدید در «${creatorTitle}»:\n${postTitle}\n${channelLink}`;

  for (const uid of supporterEitaaIds) {
    const outcome = await sendEitaaMessage(uid, message);
    if (outcome === 'sent') {
      sentCount += 1;
    } else if (outcome === 'quota_exceeded') {
      quotaHit = true;
      break; // Stop immediately on quota hit — zero retry storms
    }
  }

  if (quotaHit) {
    return sentCount > 0 ? 'partial' : 'quota_exceeded';
  }

  if (sentCount === supporterEitaaIds.length) {
    return 'sent';
  }

  return sentCount > 0 ? 'partial' : 'quota_exceeded';
}
