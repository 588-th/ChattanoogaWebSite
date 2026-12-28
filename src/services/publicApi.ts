import type { ApplicationPartnerMode, SiteContentSnapshot } from '../data/cmsSchema';

async function parseJsonSafe(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchSiteContent(): Promise<SiteContentSnapshot> {
  const res = await fetch('/api/content', {
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Ошибка запроса (${res.status})`;
    throw new Error(msg);
  }
  return data as SiteContentSnapshot;
}

export function recordPageVisitApi(referrer: string): void {
  const payload = JSON.stringify({ referrer });
  void fetch('/api/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Non-critical analytics beacon
  });
}

export type SocialClickPlacement = 'header' | 'footer' | 'privacy' | 'other';

export function recordSocialClickApi(
  socialId: string,
  placement: SocialClickPlacement,
): void {
  const trimmedId = socialId.trim();
  if (!trimmedId) return;
  const payload = JSON.stringify({ socialId: trimmedId, placement });
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const sent = navigator.sendBeacon(
        '/api/analytics/social-click',
        new Blob([payload], { type: 'application/json' }),
      );
      if (sent) return;
    } catch {
      // Fall through to keepalive fetch
    }
  }
  void fetch('/api/analytics/social-click', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Non-critical analytics beacon
  });
}

export async function submitIntakeApplicationApi(input: {
  name: string;
  contact: string;
  direction: string;
  partnerMode: ApplicationPartnerMode;
  comment: string;
  consentAccepted?: boolean;
  website?: string;
}): Promise<{ ok: boolean; id: string }> {
  const res = await fetch('/api/applications', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Ошибка запроса (${res.status})`;
    throw new Error(msg);
  }
  return data as { ok: boolean; id: string };
}
