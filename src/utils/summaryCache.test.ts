import test from 'node:test';
import assert from 'node:assert/strict';
import type { ServiceLiveSummary } from '../types/workspace';
import {
  isSummaryCacheFresh,
  RATE_LIMIT_MESSAGE,
  RequestDeduplicator,
  shouldSkipSummaryFetch,
  SUMMARY_CACHE_TTL_MS,
} from './summaryCache';

test('isSummaryCacheFresh returns true inside 60s TTL and false after expiration', () => {
  const baseTime = 1_700_000_000_000;
  const loadedSummary: ServiceLiveSummary = {
    status: 'loaded',
    summaryLine: '3 recent files',
    items: [],
    fetchedAt: baseTime,
  };

  assert.equal(SUMMARY_CACHE_TTL_MS, 60_000);
  assert.equal(isSummaryCacheFresh(loadedSummary, baseTime + 59_999), true);
  assert.equal(isSummaryCacheFresh(loadedSummary, baseTime + 60_000), false);
  assert.equal(isSummaryCacheFresh(loadedSummary, baseTime + 90_000), false);
});

test('isSummaryCacheFresh treats error, idle, loading, and rate_limited as never fresh', () => {
  const now = 1_700_000_000_000;
  for (const status of ['idle', 'loading', 'error', 'rate_limited'] as const) {
    const summary: ServiceLiveSummary = {
      status,
      summaryLine: 'state',
      items: [],
      fetchedAt: now,
    };
    assert.equal(isSummaryCacheFresh(summary, now + 100), false);
  }
});

test('shouldSkipSummaryFetch prevents auto-retry on rate_limited unless force is true', () => {
  const rateLimited: ServiceLiveSummary = {
    status: 'rate_limited',
    summaryLine: RATE_LIMIT_MESSAGE,
    items: [],
  };

  assert.equal(shouldSkipSummaryFetch(rateLimited), true);
  assert.equal(shouldSkipSummaryFetch(rateLimited, { force: false }), true);
  assert.equal(shouldSkipSummaryFetch(rateLimited, { force: true }), false);
});

test('shouldSkipSummaryFetch serves fresh cache unless force is true and always skips loading', () => {
  const now = 1_700_000_000_000;
  const fresh: ServiceLiveSummary = {
    status: 'loaded',
    summaryLine: 'Cached data',
    items: [],
    fetchedAt: now - 15_000,
  };
  const stale: ServiceLiveSummary = {
    status: 'loaded',
    summaryLine: 'Old data',
    items: [],
    fetchedAt: now - 65_000,
  };
  const loading: ServiceLiveSummary = {
    status: 'loading',
    summaryLine: 'Loading',
    items: [],
  };

  assert.equal(shouldSkipSummaryFetch(fresh, { now }), true);
  assert.equal(shouldSkipSummaryFetch(fresh, { now, force: true }), false);
  assert.equal(shouldSkipSummaryFetch(stale, { now }), false);
  assert.equal(shouldSkipSummaryFetch(loading, { now, force: true }), true);
});

test('RequestDeduplicator coalesces concurrent in-flight requests and cleans up after resolution', async () => {
  const dedup = new RequestDeduplicator<string, string>();
  let calls = 0;

  let resolvePromise!: (val: string) => void;
  const deferred = new Promise<string>((resolve) => {
    resolvePromise = resolve;
  });

  const p1 = dedup.run('gmail', () => {
    calls += 1;
    return deferred;
  });
  const p2 = dedup.run('gmail', () => {
    calls += 1;
    return Promise.resolve('should-not-run');
  });

  assert.equal(calls, 1);
  assert.equal(dedup.has('gmail'), true);
  assert.equal(dedup.size(), 1);
  assert.equal(p1, p2);

  resolvePromise('ok-gmail');
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1, 'ok-gmail');
  assert.equal(r2, 'ok-gmail');
  assert.equal(dedup.has('gmail'), false);
  assert.equal(dedup.size(), 0);

  // Subsequent call after completion triggers a fresh factory call
  const r3 = await dedup.run('gmail', async () => {
    calls += 1;
    return 'second-call';
  });
  assert.equal(r3, 'second-call');
  assert.equal(calls, 2);
});

test('RequestDeduplicator cleans up key when a request rejects', async () => {
  const dedup = new RequestDeduplicator<string, string>();
  await assert.rejects(
    dedup.run('calendar', async () => {
      throw new Error('network failed');
    }),
    /network failed/
  );
  assert.equal(dedup.has('calendar'), false);
  assert.equal(dedup.size(), 0);
});
