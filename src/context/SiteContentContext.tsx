import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_SITE_CONTENT,
  type ApplicationStatus,
  type ClubEventRecord,
  type DirectionRecord,
  type FaqItemRecord,
  type GalleryItemRecord,
  type IntakeApplicationRecord,
  type PricingOptionRecord,
  type ReorderCollectionKey,
  type ScheduleSlotRecord,
  type SiteConfigData,
  type SiteContentSnapshot,
  type SocialLinkRecord,
  type VenueRecord,
} from '../data/cmsSchema';
import { captureUtmParams, fetchSiteContent, recordPageVisitApi } from '../services/publicApi';
import type {
  AnalyticsPeriod,
  AnalyticsSummary,
  AuditLogEntry,
  AuthStatusResponse,
  AuthUserSummary,
  MediaLibraryResponse,
  PublicAdminUser,
  SiteBackupPayload,
  UploadMediaResult,
} from '../services/apiService';

const loadAdminApi = () => import('../services/apiService');

export type AdminTabKey =
  | 'general'
  | 'socials'
  | 'directions'
  | 'schedule'
  | 'venues'
  | 'events'
  | 'gallery'
  | 'media'
  | 'faq'
  | 'applications'
  | 'stats'
  | 'users'
  | 'audit'
  | 'security';

function isAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.replace(/\/+$/, '');
  return p === '/admin' || window.location.hash === '#admin';
}

function readHydratedInitialContent(): SiteContentSnapshot | null {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById('__INITIAL_CONTENT__');
  if (!el || !el.textContent) return null;
  try {
    const parsed = JSON.parse(el.textContent) as SiteContentSnapshot;
    if (parsed && typeof parsed === 'object' && parsed.siteConfig && Array.isArray(parsed.directions)) {
      return parsed;
    }
  } catch {
    // Fall back to /api/content fetch if inline payload is malformed
  }
  return null;
}

interface SiteContentContextValue {
  content: SiteContentSnapshot;
  loading: boolean;
  authReady: boolean;
  authStatus: AuthStatusResponse;
  currentUser: AuthUserSummary | null;
  isAdmin: boolean;
  isOwner: boolean;
  adminPanelOpen: boolean;
  activeAdminTab: AdminTabKey;
  openAdminPanel: (tab?: AdminTabKey) => void;
  closeAdminPanel: () => void;
  setActiveAdminTab: (tab: AdminTabKey) => void;
  setupOwner: (username: string, displayName: string, password: string) => Promise<void>;
  signInWithCredentials: (username: string, password: string) => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  listAdminUsers: () => Promise<PublicAdminUser[]>;
  createAdminUser: (input: {
    username: string;
    displayName: string;
    password: string;
  }) => Promise<PublicAdminUser[]>;
  deleteAdminUser: (id: string) => Promise<PublicAdminUser[]>;
  resetAdminUserPassword: (id: string, newPassword: string) => Promise<void>;
  listAuditLogs: (options?: { limit?: number; username?: string }) => Promise<AuditLogEntry[]>;
  rollbackAuditLog: (id: number, usernameFilter?: string) => Promise<AuditLogEntry[]>;
  fetchAnalytics: (period?: AnalyticsPeriod) => Promise<AnalyticsSummary>;
  resetAnalytics: () => Promise<AnalyticsSummary>;
  fetchApplications: (status?: ApplicationStatus) => Promise<IntakeApplicationRecord[]>;
  updateApplication: (
    id: string,
    patch: { status?: ApplicationStatus; adminNote?: string },
  ) => Promise<IntakeApplicationRecord[]>;
  deleteApplication: (id: string) => Promise<IntakeApplicationRecord[]>;
  refreshContent: () => Promise<void>;
  resetDefaults: () => Promise<void>;
  updateSiteConfig: (config: SiteConfigData) => Promise<void>;
  upsertDirection: (item: DirectionRecord) => Promise<void>;
  deleteDirection: (id: string) => Promise<void>;
  upsertScheduleSlot: (item: ScheduleSlotRecord) => Promise<void>;
  deleteScheduleSlot: (id: string) => Promise<void>;
  upsertPricingOption: (item: PricingOptionRecord) => Promise<void>;
  deletePricingOption: (id: string) => Promise<void>;
  upsertVenue: (item: VenueRecord) => Promise<void>;
  deleteVenue: (id: string) => Promise<void>;
  upsertClubEvent: (item: ClubEventRecord) => Promise<void>;
  deleteClubEvent: (id: string) => Promise<void>;
  upsertGalleryItem: (item: GalleryItemRecord) => Promise<void>;
  deleteGalleryItem: (id: string) => Promise<void>;
  upsertFaqItem: (item: FaqItemRecord) => Promise<void>;
  deleteFaqItem: (id: string) => Promise<void>;
  upsertSocialLink: (item: SocialLinkRecord) => Promise<void>;
  deleteSocialLink: (id: string) => Promise<void>;
  reorderItems: (collection: ReorderCollectionKey, orderedIds: string[]) => Promise<void>;
  uploadMediaFile: (dataUrl: string, originalName?: string) => Promise<UploadMediaResult>;
  fetchMediaLibrary: () => Promise<MediaLibraryResponse>;
  renameMediaFile: (url: string, label: string) => Promise<MediaLibraryResponse>;
  deleteMediaFile: (filename: string) => Promise<MediaLibraryResponse>;
  exportBackup: () => Promise<SiteBackupPayload>;
  restoreBackup: (payload: unknown) => Promise<void>;
}

const SiteContentContext = createContext<SiteContentContextValue | null>(null);

export function SiteContentProvider({ children }: { children: ReactNode }) {
  const initialHydratedRef = useRef<SiteContentSnapshot | null | undefined>(undefined);
  if (initialHydratedRef.current === undefined) {
    initialHydratedRef.current = readHydratedInitialContent();
  }
  const hasHydratedContent = initialHydratedRef.current !== null;

  const [content, setContent] = useState<SiteContentSnapshot>(
    () => initialHydratedRef.current ?? DEFAULT_SITE_CONTENT,
  );
  const [loading, setLoading] = useState(!hasHydratedContent);

  // Session Bearer token kept strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    configured: false,
    envManaged: false,
    authenticated: false,
  });

  const [adminPanelOpen, setAdminPanelOpen] = useState<boolean>(() => isAdminRoute());
  const [activeAdminTab, setActiveAdminTab] = useState<AdminTabKey>('general');

  const isAdmin = Boolean(authToken && authStatus.authenticated);
  const currentUser = isAdmin ? (authStatus.user ?? null) : null;
  const isOwner = Boolean(currentUser && currentUser.role === 'owner');

  const refreshContent = useCallback(async () => {
    try {
      const next = await fetchSiteContent();
      setContent(next);
    } catch (error) {
      console.error('Failed to load site content from SQLite API:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    const activeToken = authTokenRef.current;
    try {
      const api = await loadAdminApi();
      const status = await api.fetchAuthStatus(activeToken);
      setAuthStatus(status);
      if (!status.authenticated && activeToken) {
        authTokenRef.current = null;
        setAuthToken(null);
      }
    } catch (error) {
      console.error('Failed to fetch auth status:', error);
    } finally {
      setAuthReady(true);
    }
  }, []);

  const visitRecordedRef = useRef(false);

  useEffect(() => {
    if (!hasHydratedContent) {
      void refreshContent();
    }
    if (isAdminRoute()) {
      void refreshAuthStatus();
    }
  }, [hasHydratedContent, refreshContent, refreshAuthStatus]);

  // Defer non-critical analytics beacon until after load/idle so it stays off the critical path
  useEffect(() => {
    if (visitRecordedRef.current) return;
    if (isAdminRoute()) return;

    const sendVisit = () => {
      if (visitRecordedRef.current) return;
      visitRecordedRef.current = true;
      const utm = captureUtmParams();
      recordPageVisitApi(typeof document !== 'undefined' ? document.referrer : '', utm);
    };

    let timerId: number | null = null;
    let idleId: number | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const scheduleIdle = () => {
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(sendVisit, { timeout: 3000 });
      } else {
        timerId = window.setTimeout(sendVisit, 2000);
      }
    };

    if (document.readyState === 'complete') {
      scheduleIdle();
    } else {
      window.addEventListener('load', scheduleIdle, { once: true });
    }

    return () => {
      window.removeEventListener('load', scheduleIdle);
      if (timerId !== null) window.clearTimeout(timerId);
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      if (isAdminRoute()) {
        setAdminPanelOpen(true);
        void refreshAuthStatus();
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, [refreshAuthStatus]);

  const requireToken = useCallback((): string => {
    if (!authTokenRef.current || !authStatus.authenticated) {
      throw new Error('Для сохранения изменений войдите как администратор.');
    }
    return authTokenRef.current;
  }, [authStatus.authenticated]);

  const openAdminPanel = useCallback(
    (tab?: AdminTabKey) => {
      if (tab) setActiveAdminTab(tab);
      setAdminPanelOpen(true);
      void refreshAuthStatus();
    },
    [refreshAuthStatus],
  );

  const closeAdminPanel = useCallback(() => {
    setAdminPanelOpen(false);
    if (isAdminRoute()) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const setupOwner = useCallback(
    async (username: string, displayName: string, password: string) => {
      const api = await loadAdminApi();
      const res = await api.setupOwnerAccount(username, displayName, password);
      authTokenRef.current = res.token;
      setAuthToken(res.token);
      setActiveAdminTab('general');
      setAuthStatus({
        configured: true,
        envManaged: res.envManaged,
        authenticated: true,
        user: res.user,
        dbPathLabel: res.dbPathLabel,
      });
    },
    [],
  );

  const signInWithCredentials = useCallback(async (username: string, password: string) => {
    const api = await loadAdminApi();
    const res = await api.loginAdmin(username, password);
    authTokenRef.current = res.token;
    setAuthToken(res.token);
    setActiveAdminTab('general');
    setAuthStatus({
      configured: true,
      envManaged: res.envManaged,
      authenticated: true,
      user: res.user,
      dbPathLabel: res.dbPathLabel,
    });
  }, []);

  const updatePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.changeAdminPassword(currentPassword, newPassword, token);
      if (res.token) {
        authTokenRef.current = res.token;
        setAuthToken(res.token);
      }
    },
    [requireToken],
  );

  const signOutUser = useCallback(async () => {
    const token = authTokenRef.current;
    authTokenRef.current = null;
    setAuthToken(null);
    setActiveAdminTab('general');
    setAuthStatus((prev) => ({ ...prev, authenticated: false, user: undefined }));
    if (token) {
      try {
        const api = await loadAdminApi();
        await api.logoutAdmin(token);
      } catch {
        // Ignore network errors on logout after clearing local memory token
      }
    }
  }, []);

  const listAdminUsers = useCallback(async (): Promise<PublicAdminUser[]> => {
    const token = requireToken();
    const api = await loadAdminApi();
    const res = await api.fetchAdminUsersApi(token);
    return res.users;
  }, [requireToken]);

  const createAdminUser = useCallback(
    async (input: {
      username: string;
      displayName: string;
      password: string;
    }): Promise<PublicAdminUser[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.createAdminUserApi(input, token);
      return res.users;
    },
    [requireToken],
  );

  const deleteAdminUser = useCallback(
    async (id: string): Promise<PublicAdminUser[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.deleteAdminUserApi(id, token);
      return res.users;
    },
    [requireToken],
  );

  const resetAdminUserPassword = useCallback(
    async (id: string, newPassword: string): Promise<void> => {
      const token = requireToken();
      const api = await loadAdminApi();
      await api.resetAdminUserPasswordApi(id, newPassword, token);
    },
    [requireToken],
  );

  const listAuditLogs = useCallback(
    async (options?: { limit?: number; username?: string }): Promise<AuditLogEntry[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.fetchAuditLogsApi(token, options);
      return res.logs;
    },
    [requireToken],
  );

  const rollbackAuditLog = useCallback(
    async (id: number, usernameFilter?: string): Promise<AuditLogEntry[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.rollbackAuditLogApi(id, token, usernameFilter);
      setContent(res.content);
      return res.logs;
    },
    [requireToken],
  );

  const fetchAnalytics = useCallback(
    async (period: AnalyticsPeriod = 30): Promise<AnalyticsSummary> => {
      const token = requireToken();
      const api = await loadAdminApi();
      return api.fetchAnalyticsApi(token, period);
    },
    [requireToken],
  );

  const resetAnalytics = useCallback(async (): Promise<AnalyticsSummary> => {
    const token = requireToken();
    const api = await loadAdminApi();
    return api.resetAnalyticsApi(token);
  }, [requireToken]);

  const resetDefaults = useCallback(async () => {
    const token = requireToken();
    const api = await loadAdminApi();
    const next = await api.resetDefaultsApi(token);
    setContent(next);
  }, [requireToken]);

  const updateSiteConfig = useCallback(
    async (config: SiteConfigData) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveSiteConfigApi(config, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertDirection = useCallback(
    async (item: DirectionRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveDirectionApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteDirection = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteDirectionApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertScheduleSlot = useCallback(
    async (item: ScheduleSlotRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveScheduleSlotApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteScheduleSlot = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteScheduleSlotApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertPricingOption = useCallback(
    async (item: PricingOptionRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.savePricingOptionApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deletePricingOption = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deletePricingOptionApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertVenue = useCallback(
    async (item: VenueRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveVenueApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteVenue = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteVenueApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertClubEvent = useCallback(
    async (item: ClubEventRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveClubEventApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteClubEvent = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteClubEventApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertGalleryItem = useCallback(
    async (item: GalleryItemRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveGalleryItemApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteGalleryItem = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteGalleryItemApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertFaqItem = useCallback(
    async (item: FaqItemRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveFaqItemApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteFaqItem = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteFaqItemApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const upsertSocialLink = useCallback(
    async (item: SocialLinkRecord) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.saveSocialLinkApi(item, token);
      setContent(next);
    },
    [requireToken],
  );

  const deleteSocialLink = useCallback(
    async (id: string) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.deleteSocialLinkApi(id, token);
      setContent(next);
    },
    [requireToken],
  );

  const reorderItems = useCallback(
    async (collection: ReorderCollectionKey, orderedIds: string[]) => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.reorderCollectionApi(collection, orderedIds, token);
      setContent(next);
    },
    [requireToken],
  );

  const uploadMediaFile = useCallback(
    async (dataUrl: string, originalName?: string): Promise<UploadMediaResult> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.uploadMediaApi(dataUrl, token, originalName);
      if (res.url && res.label) {
        setContent((prev) => ({
          ...prev,
          mediaLabels: {
            ...(prev.mediaLabels ?? {}),
            [res.url]: res.label!,
          },
        }));
      }
      return res;
    },
    [requireToken],
  );

  const fetchMediaLibrary = useCallback(async (): Promise<MediaLibraryResponse> => {
    const token = requireToken();
    const api = await loadAdminApi();
    return api.fetchMediaLibraryApi(token);
  }, [requireToken]);

  const renameMediaFile = useCallback(
    async (url: string, label: string): Promise<MediaLibraryResponse> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.renameMediaFileApi(url, label, token);
      if (res.content) {
        setContent(res.content);
      }
      return {
        items: res.items,
        totalUploadedBytes: res.totalUploadedBytes,
        uploadedCount: res.uploadedCount,
      };
    },
    [requireToken],
  );

  const deleteMediaFile = useCallback(
    async (filename: string): Promise<MediaLibraryResponse> => {
      const token = requireToken();
      const api = await loadAdminApi();
      return api.deleteMediaFileApi(filename, token);
    },
    [requireToken],
  );

  const exportBackup = useCallback(async (): Promise<SiteBackupPayload> => {
    const token = requireToken();
    const api = await loadAdminApi();
    return api.downloadBackupApi(token);
  }, [requireToken]);

  const restoreBackup = useCallback(
    async (payload: unknown): Promise<void> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const next = await api.restoreBackupApi(payload, token);
      setContent(next);
    },
    [requireToken],
  );

  const fetchApplications = useCallback(
    async (status?: ApplicationStatus): Promise<IntakeApplicationRecord[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.fetchApplicationsApi(token, status);
      return res.applications;
    },
    [requireToken],
  );

  const updateApplication = useCallback(
    async (
      id: string,
      patch: { status?: ApplicationStatus; adminNote?: string },
    ): Promise<IntakeApplicationRecord[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.updateApplicationApi(id, patch, token);
      return res.applications;
    },
    [requireToken],
  );

  const deleteApplication = useCallback(
    async (id: string): Promise<IntakeApplicationRecord[]> => {
      const token = requireToken();
      const api = await loadAdminApi();
      const res = await api.deleteApplicationApi(id, token);
      return res.applications;
    },
    [requireToken],
  );

  const value = useMemo<SiteContentContextValue>(
    () => ({
      content,
      loading,
      authReady,
      authStatus,
      currentUser,
      isAdmin,
      isOwner,
      adminPanelOpen,
      activeAdminTab,
      openAdminPanel,
      closeAdminPanel,
      setActiveAdminTab,
      setupOwner,
      signInWithCredentials,
      updatePassword,
      signOutUser,
      listAdminUsers,
      createAdminUser,
      deleteAdminUser,
      resetAdminUserPassword,
      listAuditLogs,
      rollbackAuditLog,
      fetchAnalytics,
      resetAnalytics,
      fetchApplications,
      updateApplication,
      deleteApplication,
      refreshContent,
      resetDefaults,
      updateSiteConfig,
      upsertDirection,
      deleteDirection,
      upsertScheduleSlot,
      deleteScheduleSlot,
      upsertPricingOption,
      deletePricingOption,
      upsertVenue,
      deleteVenue,
      upsertClubEvent,
      deleteClubEvent,
      upsertGalleryItem,
      deleteGalleryItem,
      upsertFaqItem,
      deleteFaqItem,
      upsertSocialLink,
      deleteSocialLink,
      reorderItems,
      uploadMediaFile,
      fetchMediaLibrary,
      renameMediaFile,
      deleteMediaFile,
      exportBackup,
      restoreBackup,
    }),
    [
      content,
      loading,
      authReady,
      authStatus,
      currentUser,
      isAdmin,
      isOwner,
      adminPanelOpen,
      activeAdminTab,
      openAdminPanel,
      closeAdminPanel,
      setupOwner,
      signInWithCredentials,
      updatePassword,
      signOutUser,
      listAdminUsers,
      createAdminUser,
      deleteAdminUser,
      resetAdminUserPassword,
      listAuditLogs,
      rollbackAuditLog,
      fetchAnalytics,
      resetAnalytics,
      fetchApplications,
      updateApplication,
      deleteApplication,
      refreshContent,
      resetDefaults,
      updateSiteConfig,
      upsertDirection,
      deleteDirection,
      upsertScheduleSlot,
      deleteScheduleSlot,
      upsertPricingOption,
      deletePricingOption,
      upsertVenue,
      deleteVenue,
      upsertClubEvent,
      deleteClubEvent,
      upsertGalleryItem,
      deleteGalleryItem,
      upsertFaqItem,
      deleteFaqItem,
      upsertSocialLink,
      deleteSocialLink,
      reorderItems,
      uploadMediaFile,
      fetchMediaLibrary,
      renameMediaFile,
      deleteMediaFile,
      exportBackup,
      restoreBackup,
    ],
  );

  return (
    <SiteContentContext.Provider value={value}>
      {children}
    </SiteContentContext.Provider>
  );
}

export function useSiteContent(): SiteContentContextValue {
  const ctx = useContext(SiteContentContext);
  if (!ctx) {
    throw new Error('useSiteContent must be used inside SiteContentProvider');
  }
  return ctx;
}
