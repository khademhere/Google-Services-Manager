import { useCallback, useEffect, useState } from 'react';
import type { ActivityHistoryEntry, ActivitySource, ActivityStatus } from '../types/chat';
import { safeWriteStorageJson } from '../utils/workspaceContext';

const ACTIVITY_HISTORY_STORAGE_KEY = 'gsm_activity_history_v1';
const MAX_HISTORY_ENTRIES = 200;

function loadInitialActivityHistory(): ActivityHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ACTIVITY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ActivityHistoryEntry =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.actionLabel === 'string'
          )
      )
      .slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export interface RecordActionInput {
  serviceId: ActivityHistoryEntry['serviceId'];
  actionLabel: string;
  status: ActivityStatus;
  detail: string;
  url?: string;
  source?: ActivitySource;
  sessionId?: string;
  sessionTitle?: string;
  routineName?: string;
}

/**
 * Persistent structured `activityHistory` hook capturing every action triggered via
 * Text Chat, Live Voice, or Smart Routines with safe localStorage quota handling.
 */
export function useActivityHistory(
  onMirrorToShell?: (entry: ActivityHistoryEntry) => void
) {
  const [activityHistory, setActivityHistory] = useState<ActivityHistoryEntry[]>(
    loadInitialActivityHistory
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bounded = activityHistory.slice(0, MAX_HISTORY_ENTRIES);
    safeWriteStorageJson(window.localStorage, ACTIVITY_HISTORY_STORAGE_KEY, bounded, [
      (list) => list.slice(0, 80),
      (list) => list.slice(0, 30),
    ]);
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
        source: input.source ?? 'chat',
        sessionId: input.sessionId,
        sessionTitle: input.sessionTitle,
        routineName: input.routineName,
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
