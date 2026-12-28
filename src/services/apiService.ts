import type {
  ApplicationPartnerMode,
  ApplicationStatus,
  ClubEventRecord,
  DirectionRecord,
  FaqItemRecord,
  GalleryItemRecord,
  IntakeApplicationRecord,
  PricingOptionRecord,
  ReorderCollectionKey,
  ScheduleSlotRecord,
  SiteConfigData,
  SiteContentSnapshot,
  SocialLinkRecord,
  VenueRecord,
} from '../data/cmsSchema';

export interface AuthUserSummary {
  id: string;
  username: string;
  displayName: string;
  role: 'owner' | 'admin';
  envManaged: boolean;
}

export interface AuthStatusResponse {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
  user?: AuthUserSummary;
  dbPathLabel?: string;
}

export interface AuthSessionResponse {
  token: string;
  expiresAt: number;
  envManaged: boolean;
  dbPathLabel?: string;
  user: AuthUserSummary;
}

export interface PublicAdminUser {
  id: string;
  username: string;
  displayName: string;
  role: 'owner' | 'admin';
  createdAt: string;
  createdBy: string;
  lastLoginAt: string | null;
}

export interface AuditLogEntry {
  id: number;
  createdAt: string;
  actorId: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  section: string;
  targetId: string;
  summary: string;
  canRollback: boolean;
  rolledBackAt: string | null;
  rolledBackBy: string | null;
}

export interface SiteBackupPayload {
  version: number;
  exportedAt: string;
  club: string;
  content: SiteContentSnapshot;
}

export type AnalyticsPeriod = number | 'all';

export interface AnalyticsDayPoint {
  day: string;
  views: number;
  uniqueVisitors: number;
  mobileViews: number;
  desktopViews: number;
  socialClicks: number;
  applications: number;
}

export interface AnalyticsSourceItem {
  source: string;
  views: number;
}

export interface AnalyticsSocialClickItem {
  socialId: string;
  name: string;
  clicks: number;
  headerClicks: number;
  footerClicks: number;
  otherClicks: number;
}

export interface AnalyticsSocialSummary {
  today: number;
  last7Days: number;
  last30Days: number;
  windowTotal: number;
  allTime: number;
  firstDay: string | null;
  byPlacement: {
    header: number;
    footer: number;
    other: number;
  };
  items: AnalyticsSocialClickItem[];
}

export interface AnalyticsApplicationsSummary {
  today: number;
  last7Days: number;
  last30Days: number;
  windowTotal: number;
  allTime: number;
  firstDay: string | null;
  windowUniqueVisitors: number;
  conversionRatePct: number;
  socialConversionRatePct: number;
  partnerSplit: {
    solo: number;
    pair: number;
  };
  byDirection: Array<{ direction: string; count: number }>;
}

export interface AnalyticsUtmItem {
  source: string;
  medium: string;
  campaign: string;
  views: number;
  uniqueVisitors: number;
  applications: number;
  conversionRatePct: number;
}

export interface AnalyticsEngagementItem {
  target: string;
  uniqueVisitors: number;
  totalEvents: number;
  reachPct: number;
}

export interface AnalyticsEngagementSummary {
  sections: AnalyticsEngagementItem[];
  actions: AnalyticsEngagementItem[];
}

export interface AnalyticsSummary {
  daysWindow: number;
  isAllTime: boolean;
  today: { views: number; uniqueVisitors: number };
  last7Days: { views: number; uniqueVisitors: number };
  last30Days: { views: number; uniqueVisitors: number };
  allTime: { views: number; uniqueVisitors: number; firstDay: string | null };
  devices: { mobileViews: number; desktopViews: number };
  daily: AnalyticsDayPoint[];
  topSources: AnalyticsSourceItem[];
  socialClicks: AnalyticsSocialSummary;
  applications: AnalyticsApplicationsSummary;
  utmCampaigns: AnalyticsUtmItem[];
  engagement: AnalyticsEngagementSummary;
}

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Ошибка запроса (${res.status}).`;
    throw new Error(message);
  }
  return data as T;
}

export function fetchSiteContent(): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>('/api/content');
}

export function fetchAuthStatus(token: string | null): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>('/api/auth/status', { token });
}

export function setupOwnerAccount(
  username: string,
  displayName: string,
  password: string,
): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('/api/auth/setup', {
    method: 'POST',
    body: { username, displayName, password },
  });
}

export function loginAdmin(username: string, password: string): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: { username, password },
  });
}

export function logoutAdmin(token: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    token,
  });
}

export function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
  token: string,
): Promise<{ ok: boolean; token?: string; expiresAt?: number }> {
  return apiRequest<{ ok: boolean; token?: string; expiresAt?: number }>(
    '/api/auth/change-password',
    {
      method: 'POST',
      token,
      body: { currentPassword, newPassword },
    },
  );
}

export function fetchAdminUsersApi(token: string): Promise<{ users: PublicAdminUser[] }> {
  return apiRequest<{ users: PublicAdminUser[] }>('/api/admin/users', { token });
}

export function createAdminUserApi(
  input: { username: string; displayName: string; password: string },
  token: string,
): Promise<{ user: PublicAdminUser; users: PublicAdminUser[] }> {
  return apiRequest<{ user: PublicAdminUser; users: PublicAdminUser[] }>('/api/admin/users', {
    method: 'POST',
    token,
    body: input,
  });
}

export function deleteAdminUserApi(
  id: string,
  token: string,
): Promise<{ ok: boolean; users: PublicAdminUser[] }> {
  return apiRequest<{ ok: boolean; users: PublicAdminUser[] }>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      token,
    },
  );
}

export function resetAdminUserPasswordApi(
  id: string,
  newPassword: string,
  token: string,
): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(id)}/reset-password`,
    {
      method: 'POST',
      token,
      body: { newPassword },
    },
  );
}

export function fetchAuditLogsApi(
  token: string,
  options?: { limit?: number; username?: string; section?: string },
): Promise<{ logs: AuditLogEntry[] }> {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.username) params.set('username', options.username);
  if (options?.section) params.set('section', options.section);
  const qs = params.toString();
  return apiRequest<{ logs: AuditLogEntry[] }>(`/api/admin/audit-logs${qs ? `?${qs}` : ''}`, {
    token,
  });
}

export function rollbackAuditLogApi(
  id: number,
  token: string,
  usernameFilter?: string,
): Promise<{ content: SiteContentSnapshot; logs: AuditLogEntry[] }> {
  const params = new URLSearchParams();
  if (usernameFilter) params.set('username', usernameFilter);
  const qs = params.toString();
  return apiRequest<{ content: SiteContentSnapshot; logs: AuditLogEntry[] }>(
    `/api/admin/audit-logs/${encodeURIComponent(String(id))}/rollback${qs ? `?${qs}` : ''}`,
    {
      method: 'POST',
      token,
    },
  );
}

export function recordPageVisitApi(referrer: string): void {
  const payload = JSON.stringify({ referrer });
  void fetch('/api/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Ignore background analytics network errors
  });
}

export function fetchAnalyticsApi(
  token: string,
  period: AnalyticsPeriod = 30,
): Promise<AnalyticsSummary> {
  const params = new URLSearchParams({ days: String(period) });
  return apiRequest<AnalyticsSummary>(`/api/admin/analytics?${params.toString()}`, { token });
}

export function resetAnalyticsApi(token: string): Promise<AnalyticsSummary> {
  return apiRequest<AnalyticsSummary>('/api/admin/analytics', {
    method: 'DELETE',
    token,
  });
}

export function submitIntakeApplicationApi(payload: {
  name: string;
  contact: string;
  direction: string;
  partnerMode: ApplicationPartnerMode;
  comment: string;
  consentAccepted?: boolean;
  website?: string;
}): Promise<{ ok: boolean; id?: string }> {
  return apiRequest<{ ok: boolean; id?: string }>('/api/applications', {
    method: 'POST',
    body: payload,
  });
}

export function fetchApplicationsApi(
  token: string,
  status?: ApplicationStatus,
): Promise<{ applications: IntakeApplicationRecord[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ applications: IntakeApplicationRecord[] }>(
    `/api/admin/applications${qs}`,
    { token },
  );
}

export function updateApplicationApi(
  id: string,
  patch: { status?: ApplicationStatus; adminNote?: string },
  token: string,
): Promise<{ application: IntakeApplicationRecord; applications: IntakeApplicationRecord[] }> {
  return apiRequest<{
    application: IntakeApplicationRecord;
    applications: IntakeApplicationRecord[];
  }>(`/api/admin/applications/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export function deleteApplicationApi(
  id: string,
  token: string,
): Promise<{ ok: boolean; applications: IntakeApplicationRecord[] }> {
  return apiRequest<{ ok: boolean; applications: IntakeApplicationRecord[] }>(
    `/api/admin/applications/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      token,
    },
  );
}

export function downloadBackupApi(token: string): Promise<SiteBackupPayload> {
  return apiRequest<SiteBackupPayload>('/api/admin/backup', { token });
}

export function restoreBackupApi(
  payload: unknown,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>('/api/admin/restore', {
    method: 'POST',
    token,
    body: payload,
  });
}

export interface UploadMediaResult {
  url: string;
  filename: string;
  label?: string;
  originalBytes?: number;
  optimizedBytes?: number;
  width?: number;
  height?: number;
  format?: string;
}

export interface MediaLibraryItem {
  id: string;
  url: string;
  label: string;
  source: 'upload' | 'builtin';
  format: string;
  bytes: number;
  createdAt: string | null;
  usedIn: string[];
  deletable: boolean;
}

export interface MediaLibraryResponse {
  items: MediaLibraryItem[];
  totalUploadedBytes: number;
  uploadedCount: number;
}

export function uploadMediaApi(
  dataUrl: string,
  token: string,
  originalName?: string,
): Promise<UploadMediaResult> {
  return apiRequest<UploadMediaResult>('/api/uploads', {
    method: 'POST',
    token,
    body: originalName ? { dataUrl, originalName } : { dataUrl },
  });
}

export function fetchMediaLibraryApi(token: string): Promise<MediaLibraryResponse> {
  return apiRequest<MediaLibraryResponse>('/api/admin/media', { token });
}

export function renameMediaFileApi(
  url: string,
  label: string,
  token: string,
): Promise<{ ok: boolean; content: SiteContentSnapshot } & MediaLibraryResponse> {
  return apiRequest<{ ok: boolean; content: SiteContentSnapshot } & MediaLibraryResponse>(
    '/api/admin/media/label',
    {
      method: 'PATCH',
      token,
      body: { url, label },
    },
  );
}

export function deleteMediaFileApi(
  filename: string,
  token: string,
): Promise<{ ok: boolean } & MediaLibraryResponse> {
  return apiRequest<{ ok: boolean } & MediaLibraryResponse>(
    `/api/admin/media/${encodeURIComponent(filename)}`,
    {
      method: 'DELETE',
      token,
    },
  );
}

export function resetDefaultsApi(token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>('/api/reset-defaults', {
    method: 'POST',
    token,
  });
}

export function saveSiteConfigApi(
  config: SiteConfigData,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>('/api/site-config', {
    method: 'PUT',
    token,
    body: config,
  });
}

export function saveDirectionApi(
  item: DirectionRecord,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/directions/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteDirectionApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/directions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveScheduleSlotApi(
  item: ScheduleSlotRecord,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/schedule/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteScheduleSlotApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/schedule/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function savePricingOptionApi(
  item: PricingOptionRecord,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/pricing/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deletePricingOptionApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/pricing/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveVenueApi(item: VenueRecord, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/venues/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteVenueApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/venues/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveClubEventApi(
  item: ClubEventRecord,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/events/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteClubEventApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/events/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveGalleryItemApi(
  item: GalleryItemRecord,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/gallery/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteGalleryItemApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/gallery/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveFaqItemApi(item: FaqItemRecord, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/faq/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteFaqItemApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/faq/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function saveSocialLinkApi(
  item: SocialLinkRecord,
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/social-links/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export function deleteSocialLinkApi(id: string, token: string): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/social-links/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function reorderCollectionApi(
  collection: ReorderCollectionKey,
  orderedIds: string[],
  token: string,
): Promise<SiteContentSnapshot> {
  return apiRequest<SiteContentSnapshot>(`/api/reorder/${encodeURIComponent(collection)}`, {
    method: 'POST',
    token,
    body: { orderedIds },
  });
}
