import { useCallback, useEffect, useState } from 'react';
import type { ActivityHistoryEntry } from '../types/chat';

const ACTIVITY_HISTORY_STORAGE_KEY = 'gsm_activity_history_v1';
const MAX_HISTORY_ENTRIES = 100;

function loadInitialActivityHistory(): ActivityHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ACTIVITY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ActivityHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export interface RecordActionInput {
  serviceId: ActivityHistoryEntry['serviceId'];
  actionLabel: string;
  status: ActivityHistoryEntry['status'];
  detail: string;
  url?: string;
}

/**
 * Lightweight structured `activityHistory` hook recording every executed or staged
 * Google Services Manager action so Prompt 6's Activity Log & Routines views can
 * consume it cleanly without refactoring.
 */
export function useActivityHistory(
  onMirrorToShell?: (entry: ActivityHistoryEntry) => void
) {
  const [activityHistory, setActivityHistory] = useState<ActivityHistoryEntry[]>(
    loadInitialActivityHistory
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        ACTIVITY_HISTORY_STORAGE_KEY,
        JSON.stringify(activityHistory.slice(0, MAX_HISTORY_ENTRIES))
      );
    } catch {
      // Ignore storage quota restrictions
    }
  }, [activityHistory]);

  const recordAction = useCallback(
    (input: RecordActionInput): ActivityHistoryEntry => {
      const entry: ActivityHistoryEntry = {
        id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        serviceId: input.serviceId,
        actionLabel: input.actionLabel,
        status: input.status,
        detail: input.detail,
        url: input.url,
      };
      setActivityHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
      onMirrorToShell?.(entry);
      return entry;
    },
    [onMirrorToShell]
  );

  const clearActivityHistory = useCallback(() => {
    setActivityHistory([]);
  }, []);

  return {
    activityHistory,
    recordAction,
    clearActivityHistory,
  };
}
