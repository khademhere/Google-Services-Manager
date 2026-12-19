import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { GOOGLE_SERVICES, GROUNDING_SOURCES } from '../data/googleServices';
import {
  GoogleServiceId,
  GoogleServiceItem,
  GroundingSourceBadge,
  ServiceConnectionStatus,
  ServiceLiveSummary,
} from '../types/workspace';
import {
  clearCachedAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../services/googleAuth';
import { fetchServiceLiveSummary, type FetchSummaryResult } from '../services/workspaceApi';
import { RequestDeduplicator, shouldSkipSummaryFetch } from '../utils/summaryCache';
import {
  computeServiceStatus,
  countEnabledServices,
  toggleServiceId,
} from '../utils/workspaceLogic';

const ENABLED_SERVICES_STORAGE_KEY = 'gsm_enabled_services_v2';

function loadInitialEnabledServices(): GoogleServiceId[] {
  const validIds = new Set<GoogleServiceId>(GOOGLE_SERVICES.map((s) => s.id));
  if (typeof window === 'undefined') {
    return GOOGLE_SERVICES.filter((s) => s.defaultEnabled).map((s) => s.id);
  }
  try {
    const raw = window.localStorage.getItem(ENABLED_SERVICES_STORAGE_KEY);
    if (!raw) {
      return GOOGLE_SERVICES.filter((s) => s.defaultEnabled).map((s) => s.id);
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is GoogleServiceId => validIds.has(id as GoogleServiceId));
    }
  } catch {
    // Fallback to all 13 active
  }
  return GOOGLE_SERVICES.filter((s) => s.defaultEnabled).map((s) => s.id);
}

function createInitialSummaries(): Record<GoogleServiceId, ServiceLiveSummary> {
  const map = {} as Record<GoogleServiceId, ServiceLiveSummary>;
  for (const svc of GOOGLE_SERVICES) {
    if (svc.id === 'maps') {
      map[svc.id] = {
        status: 'grounding_ready',
        summaryLine: svc.readyPreview,
        items: [],
      };
    } else if (svc.enterpriseOnlyApi) {
      map[svc.id] = {
        status: 'enterprise_notice',
        summaryLine: svc.readyPreview,
        errorMessage:
          'Google Keep API requires a Google Workspace Enterprise account with domain-wide delegation. Consumer @gmail.com accounts cannot query Keep directly via browser OAuth.',
        items: [],
      };
    } else {
      map[svc.id] = {
        status: 'idle',
        summaryLine: svc.readyPreview,
        items: [],
      };
    }
  }
  return map;
}

export interface ServicesContextValue {
  services: readonly GoogleServiceItem[];
  groundingSources: readonly GroundingSourceBadge[];
  enabledServiceIds: GoogleServiceId[];
  activeCount: number;
  totalCount: number;
  user: User | null;
  accessToken: string | null;
  isWorkspaceConnected: boolean;
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  isRefreshingAll: boolean;
  authNotice: string | null;
  summaries: Record<GoogleServiceId, ServiceLiveSummary>;
  clearAuthNotice: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutWorkspace: () => Promise<void>;
  toggleService: (serviceId: GoogleServiceId) => boolean;
  setAllServicesEnabled: (enabled: boolean) => void;
  isServiceEnabled: (serviceId: GoogleServiceId) => boolean;
  getServiceStatus: (serviceId: GoogleServiceId) => ServiceConnectionStatus;
  refreshServiceSummary: (
    serviceId: GoogleServiceId,
    options?: { force?: boolean }
  ) => Promise<void>;
  refreshAllSummaries: (options?: {
    force?: boolean;
    tokenOverride?: string | null;
  }) => Promise<void>;
}

const ServicesContext = createContext<ServicesContextValue | null>(null);

export const ServicesProvider: React.FC<{
  children: React.ReactNode;
  onServiceActivity?: (
    title: string,
    detail: string,
    serviceIds?: GoogleServiceId[]
  ) => void;
}> = ({ children, onServiceActivity }) => {
  const [enabledServiceIds, setEnabledServiceIds] = useState<GoogleServiceId[]>(
    loadInitialEnabledServices
  );
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isRefreshingAll, setIsRefreshingAll] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [summaries, setSummaries] = useState<Record<GoogleServiceId, ServiceLiveSummary>>(
    createInitialSummaries
  );

  const activityCallbackRef = useRef(onServiceActivity);
  activityCallbackRef.current = onServiceActivity;

  const summariesRef = useRef(summaries);
  summariesRef.current = summaries;

  const deduplicatorRef = useRef(
    new RequestDeduplicator<GoogleServiceId, FetchSummaryResult>()
  );

  const isWorkspaceConnected = Boolean(user && accessToken);

  // Persist user's per-service toggles (never access tokens)
  useEffect(() => {
    try {
      window.localStorage.setItem(
        ENABLED_SERVICES_STORAGE_KEY,
        JSON.stringify(enabledServiceIds)
      );
    } catch {
      // Ignore storage quota restrictions
    }
  }, [enabledServiceIds]);

  const handleUnauthorized = useCallback(() => {
    clearCachedAccessToken();
    setAccessToken(null);
    setAuthNotice('Your Google Workspace session expired. Sign in again to refresh live data.');
  }, []);

  const refreshServiceSummary = useCallback(
    async (
      serviceId: GoogleServiceId,
      options?: { force?: boolean; tokenOverride?: string | null }
    ) => {
      const token =
        options?.tokenOverride !== undefined ? options.tokenOverride : accessToken;
      const service = GOOGLE_SERVICES.find((s) => s.id === serviceId);
      if (!service) return;

      if (service.requiresWorkspaceOAuth && !token) {
        setSummaries((prev) => ({
          ...prev,
          [serviceId]: {
            status: 'idle',
            summaryLine: service.readyPreview,
            items: [],
          },
        }));
        return;
      }

      // Skip if already loading, rate-limited (without explicit user click), or cached within 60s
      if (
        shouldSkipSummaryFetch(summariesRef.current[serviceId], {
          force: options?.force,
        })
      ) {
        return;
      }

      // Deduplicate concurrent in-flight requests for the same service
      const alreadyInFlight = deduplicatorRef.current.has(serviceId);
      if (!alreadyInFlight) {
        setSummaries((prev) => ({
          ...prev,
          [serviceId]: {
            ...prev[serviceId],
            status: 'loading',
          },
        }));
      }

      try {
        const result = await deduplicatorRef.current.run(serviceId, () =>
          fetchServiceLiveSummary(serviceId, token)
        );
        if (result.unauthorized) {
          handleUnauthorized();
        }
        setSummaries((prev) => ({
          ...prev,
          [serviceId]: result.summary,
        }));
      } catch (err: any) {
        setSummaries((prev) => ({
          ...prev,
          [serviceId]: {
            status: 'error',
            summaryLine: `Failed to inspect ${service.name}.`,
            errorMessage: err?.message || 'Unexpected network error.',
            items: [],
          },
        }));
      }
    },
    [accessToken, handleUnauthorized]
  );

  const refreshAllSummaries = useCallback(
    async (options?: { force?: boolean; tokenOverride?: string | null }) => {
      const token =
        options?.tokenOverride !== undefined ? options.tokenOverride : accessToken;
      if (!token) {
        setSummaries(createInitialSummaries());
        return;
      }

      setIsRefreshingAll(true);
      const oauthServices = GOOGLE_SERVICES.filter((s) => s.requiresWorkspaceOAuth);

      let sawUnauthorized = false;
      let hitRateLimit = false;

      // Process manually requested refresh in small sequential batches of 2 and abort immediately on 429 or 401
      const BATCH_SIZE = 2;
      for (let i = 0; i < oauthServices.length; i += BATCH_SIZE) {
        if (hitRateLimit || sawUnauthorized) break;
        const batch = oauthServices.slice(i, i + BATCH_SIZE);

        await Promise.all(
          batch.map(async (svc) => {
            if (
              shouldSkipSummaryFetch(summariesRef.current[svc.id], {
                force: options?.force,
              })
            ) {
              return;
            }

            if (!deduplicatorRef.current.has(svc.id)) {
              setSummaries((prev) => ({
                ...prev,
                [svc.id]: { ...prev[svc.id], status: 'loading' },
              }));
            }

            try {
              const result = await deduplicatorRef.current.run(svc.id, () =>
                fetchServiceLiveSummary(svc.id, token)
              );
              if (result.unauthorized) {
                sawUnauthorized = true;
              }
              if (result.rateLimited) {
                hitRateLimit = true;
              }
              setSummaries((prev) => ({
                ...prev,
                [svc.id]: result.summary,
              }));
            } catch (err: any) {
              setSummaries((prev) => ({
                ...prev,
                [svc.id]: {
                  status: 'error',
                  summaryLine: `Unable to load ${svc.name}.`,
                  errorMessage: err?.message || 'Network error while fetching summary.',
                  items: [],
                },
              }));
            }
          })
        );
      }

      if (sawUnauthorized) {
        handleUnauthorized();
      }
      setIsRefreshingAll(false);
    },
    [accessToken, handleUnauthorized]
  );

  // Initialize Firebase Auth listener on mount
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setSummaries(createInitialSummaries());
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setAccessToken(result.accessToken);
        activityCallbackRef.current?.(
          'Connected Google Workspace',
          `Signed in as ${result.user.email || result.user.displayName || 'Google Account'}. Services load live data on demand.`
        );
        return true;
      }
      return false;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthNotice('Sign-in popup was closed before completing authorization.');
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else {
        setAuthNotice(
          err?.message || 'Unable to complete Google sign-in. Please check pop-up permissions and try again.'
        );
      }
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutWorkspace = useCallback(async () => {
    try {
      await logout();
    } finally {
      deduplicatorRef.current.clear();
      setUser(null);
      setAccessToken(null);
      setAuthNotice(null);
      setSummaries(createInitialSummaries());
      activityCallbackRef.current?.(
        'Disconnected Google Workspace',
        'Cleared active Workspace access token from memory.'
      );
    }
  }, []);

  const toggleService = useCallback((serviceId: GoogleServiceId): boolean => {
    const service = GOOGLE_SERVICES.find((s) => s.id === serviceId);
    let nowEnabled = false;
    setEnabledServiceIds((prev) => {
      const next = toggleServiceId(prev, serviceId);
      nowEnabled = next.includes(serviceId);
      return next;
    });
    if (service) {
      activityCallbackRef.current?.(
        `${nowEnabled ? 'Activated' : 'Paused'} ${service.name}`,
        nowEnabled
          ? `${service.name} is now active for Google Services Manager.`
          : `${service.name} is paused and excluded from Manager actions.`,
        [serviceId]
      );
    }
    return nowEnabled;
  }, []);

  const setAllServicesEnabled = useCallback((enabled: boolean) => {
    const nextIds = enabled ? GOOGLE_SERVICES.map((s) => s.id) : [];
    setEnabledServiceIds(nextIds);
    activityCallbackRef.current?.(
      enabled ? 'Activated All 13 Services' : 'Paused All Services',
      enabled
        ? 'All 13 Google services are active for the AI Manager.'
        : 'All services have been paused.'
    );
  }, []);

  const enabledSet = useMemo(() => new Set(enabledServiceIds), [enabledServiceIds]);

  const isServiceEnabled = useCallback(
    (serviceId: GoogleServiceId) => enabledSet.has(serviceId),
    [enabledSet]
  );

  const getServiceStatus = useCallback(
    (serviceId: GoogleServiceId): ServiceConnectionStatus => {
      const service = GOOGLE_SERVICES.find((s) => s.id === serviceId);
      if (!service) return 'paused';
      return computeServiceStatus(service, enabledSet.has(serviceId), isWorkspaceConnected);
    },
    [enabledSet, isWorkspaceConnected]
  );

  const activeCount = useMemo(
    () => countEnabledServices(GOOGLE_SERVICES, enabledServiceIds),
    [enabledServiceIds]
  );

  const value = useMemo<ServicesContextValue>(
    () => ({
      services: GOOGLE_SERVICES,
      groundingSources: GROUNDING_SOURCES,
      enabledServiceIds,
      activeCount,
      totalCount: GOOGLE_SERVICES.length,
      user,
      accessToken,
      isWorkspaceConnected,
      isCheckingAuth,
      isSigningIn,
      isRefreshingAll,
      authNotice,
      summaries,
      clearAuthNotice: () => setAuthNotice(null),
      signInWithGoogle,
      signOutWorkspace,
      toggleService,
      setAllServicesEnabled,
      isServiceEnabled,
      getServiceStatus,
      refreshServiceSummary,
      refreshAllSummaries,
    }),
    [
      enabledServiceIds,
      activeCount,
      user,
      accessToken,
      isWorkspaceConnected,
      isCheckingAuth,
      isSigningIn,
      isRefreshingAll,
      authNotice,
      summaries,
      signInWithGoogle,
      signOutWorkspace,
      toggleService,
      setAllServicesEnabled,
      isServiceEnabled,
      getServiceStatus,
      refreshServiceSummary,
      refreshAllSummaries,
    ]
  );

  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
};

export function useServices(): ServicesContextValue {
  const ctx = useContext(ServicesContext);
  if (!ctx) {
    throw new Error('useServices must be used inside a ServicesProvider');
  }
  return ctx;
}
