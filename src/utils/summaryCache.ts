import type { ServiceLiveSummary } from '../types/workspace';

/** Minimum client-side cache TTL for fetched Google Workspace summaries (60 seconds). */
export const SUMMARY_CACHE_TTL_MS = 60_000;

/** Consistent subtle UI copy shown when any API returns HTTP 429. */
export const RATE_LIMIT_MESSAGE = 'Paused briefly due to rate limit — click to retry';

/**
 * Returns true if a fetched summary is still within the 60-second client-side cache window.
 */
export function isSummaryCacheFresh(
  summary: ServiceLiveSummary | undefined,
  now: number = Date.now(),
  ttlMs: number = SUMMARY_CACHE_TTL_MS
): boolean {
  if (!summary) return false;
  if (
    summary.status !== 'loaded' &&
    summary.status !== 'empty' &&
    summary.status !== 'enterprise_notice'
  ) {
    return false;
  }
  if (typeof summary.fetchedAt !== 'number' || !Number.isFinite(summary.fetchedAt)) {
    return false;
  }
  return now - summary.fetchedAt < ttlMs;
}

/**
 * Determines whether a Workspace summary request should be skipped to prevent
 * duplicate requests, unnecessary refetches inside the 60s TTL window, or
 * automatic retry loops after an HTTP 429 rate-limit response.
 */
export function shouldSkipSummaryFetch(
  summary: ServiceLiveSummary | undefined,
  options?: { force?: boolean; now?: number; ttlMs?: number }
): boolean {
  if (!summary) return false;

  // Never stack a second request while one is already in progress.
  if (summary.status === 'loading') {
    return true;
  }

  // Explicit user click ("Refresh" / "Retry") or post-write sync bypasses cache & 429 pause.
  if (options?.force) {
    return false;
  }

  // Never retry automatically after HTTP 429 — wait for explicit user click.
  if (summary.status === 'rate_limited') {
    return true;
  }

  // Serve cached data when still within the 60-second TTL window.
  if (isSummaryCacheFresh(summary, options?.now, options?.ttlMs)) {
    return true;
  }

  return false;
}

/**
 * Deduplicates concurrent in-flight async calls keyed by identifier (e.g., GoogleServiceId).
 * If a request for the same key is already running, callers receive the exact same Promise.
 */
export class RequestDeduplicator<K, V> {
  private readonly inFlight = new Map<K, Promise<V>>();

  run(key: K, factory: () => Promise<V>): Promise<V> {
    const existing = this.inFlight.get(key);
    if (existing) {
      return existing;
    }

    let rawPromise: Promise<V>;
    try {
      rawPromise = factory();
    } catch (err) {
      rawPromise = Promise.reject(err);
    }

    const promise = rawPromise.finally(() => {
      if (this.inFlight.get(key) === promise) {
        this.inFlight.delete(key);
      }
    });

    this.inFlight.set(key, promise);
    return promise;
  }

  has(key: K): boolean {
    return this.inFlight.has(key);
  }

  size(): number {
    return this.inFlight.size;
  }

  clear(): void {
    this.inFlight.clear();
  }
}
