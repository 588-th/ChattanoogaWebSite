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

export interface UtmParams {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
}

const UTM_STORAGE_KEY = 'chattanooga_utm_v1';

function cleanClientUtm(raw: string | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase().slice(0, 64);
}

export function captureUtmParams(): UtmParams {
  const empty: UtmParams = { utmSource: '', utmMedium: '', utmCampaign: '' };
  if (typeof window === 'undefined') return empty;
  try {
    const search = new URLSearchParams(window.location.search);
    const utmSource = cleanClientUtm(search.get('utm_source'));
    const utmMedium = cleanClientUtm(search.get('utm_medium'));
    const utmCampaign = cleanClientUtm(search.get('utm_campaign'));
    if (utmSource || utmMedium || utmCampaign) {
      const captured: UtmParams = { utmSource, utmMedium, utmCampaign };
      try {
        window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(captured));
      } catch {
        // Ignore storage restrictions
      }
      return captured;
    }
  } catch {
    // Ignore URL parse errors
  }
  return getStoredUtmParams();
}

export function getStoredUtmParams(): UtmParams {
  const empty: UtmParams = { utmSource: '', utmMedium: '', utmCampaign: '' };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<UtmParams>;
    return {
      utmSource: cleanClientUtm(typeof parsed.utmSource === 'string' ? parsed.utmSource : ''),
      utmMedium: cleanClientUtm(typeof parsed.utmMedium === 'string' ? parsed.utmMedium : ''),
      utmCampaign: cleanClientUtm(typeof parsed.utmCampaign === 'string' ? parsed.utmCampaign : ''),
    };
  } catch {
    return empty;
  }
}

export function recordPageVisitApi(referrer: string, utm?: Partial<UtmParams>): void {
  const payload = JSON.stringify({
    referrer,
    utmSource: utm?.utmSource ?? '',
    utmMedium: utm?.utmMedium ?? '',
    utmCampaign: utm?.utmCampaign ?? '',
  });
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

function sendAnalyticsBeacon(url: string, payload: string): void {
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const sent = navigator.sendBeacon(
        url,
        new Blob([payload], { type: 'application/json' }),
      );
      if (sent) return;
    } catch {
      // Fall through to keepalive fetch
    }
  }
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Non-critical analytics beacon
  });
}

export function recordSocialClickApi(
  socialId: string,
  placement: SocialClickPlacement,
): void {
  const trimmedId = socialId.trim();
  if (!trimmedId) return;
  sendAnalyticsBeacon(
    '/api/analytics/social-click',
    JSON.stringify({ socialId: trimmedId, placement }),
  );
}

export type EngagementSectionTarget =
  | 'intake'
  | 'schedule'
  | 'venues'
  | 'events'
  | 'gallery'
  | 'faq'
  | 'signup';

export type EngagementActionTarget =
  | 'venue_map'
  | 'gallery_open'
  | 'faq_open'
  | 'announcement_click';

export function recordEngagementApi(
  kind: 'section',
  target: EngagementSectionTarget,
): void;
export function recordEngagementApi(
  kind: 'action',
  target: EngagementActionTarget,
): void;
export function recordEngagementApi(
  kind: 'section' | 'action',
  target: string,
): void {
  sendAnalyticsBeacon('/api/analytics/engagement', JSON.stringify({ kind, target }));
}

export async function submitIntakeApplicationApi(input: {
  name: string;
  contact: string;
  direction: string;
  partnerMode: ApplicationPartnerMode;
  comment: string;
  consentAccepted?: boolean;
  website?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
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
