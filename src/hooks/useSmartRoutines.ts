import { useCallback, useEffect, useState } from 'react';
import type { SmartRoutine } from '../types/chat';
import type { GoogleServiceId } from '../types/workspace';
import { safeWriteStorageJson, STARTER_SMART_ROUTINES } from '../utils/workspaceContext';

const SMART_ROUTINES_STORAGE_KEY = 'gsm_smart_routines_v1';

function loadInitialRoutines(): SmartRoutine[] {
  if (typeof window === 'undefined') return STARTER_SMART_ROUTINES;
  try {
    const raw = window.localStorage.getItem(SMART_ROUTINES_STORAGE_KEY);
    if (!raw) return STARTER_SMART_ROUTINES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return STARTER_SMART_ROUTINES;
    }
    const valid = parsed.filter(
      (item): item is SmartRoutine =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            typeof item.instructions === 'string' &&
            Array.isArray(item.serviceIds)
        )
    );
    return valid.length > 0 ? valid : STARTER_SMART_ROUTINES;
  } catch {
    return STARTER_SMART_ROUTINES;
  }
}

export interface RoutineDraftInput {
  name: string;
  description: string;
  triggerPhrase: string;
  serviceIds: GoogleServiceId[];
  instructions: string;
}

/**
 * Manages customizable Smart Routines persisted safely in localStorage.
 * Rate-limit hygiene: routines NEVER auto-execute on mount or reload.
 */
export function useSmartRoutines() {
  const [routines, setRoutines] = useState<SmartRoutine[]>(loadInitialRoutines);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    safeWriteStorageJson(window.localStorage, SMART_ROUTINES_STORAGE_KEY, routines);
  }, [routines]);

  const createRoutine = useCallback((input: RoutineDraftInput): SmartRoutine => {
    const nowIso = new Date().toISOString();
    const created: SmartRoutine = {
      id: `rtn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      description: input.description.trim() || `Custom multi-service routine for ${input.name.trim()}.`,
      triggerPhrase: input.triggerPhrase.trim() || `Run ${input.name.trim()}`,
      serviceIds: input.serviceIds,
      instructions: input.instructions.trim(),
      isStarter: false,
      updatedAt: nowIso,
    };
    setRoutines((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateRoutine = useCallback((routineId: string, input: RoutineDraftInput) => {
    const nowIso = new Date().toISOString();
    setRoutines((prev) =>
      prev.map((item) =>
        item.id === routineId
          ? {
              ...item,
              name: input.name.trim(),
              description: input.description.trim() || item.description,
              triggerPhrase: input.triggerPhrase.trim() || `Run ${input.name.trim()}`,
              serviceIds: input.serviceIds,
              instructions: input.instructions.trim(),
              updatedAt: nowIso,
            }
          : item
      )
    );
  }, []);

  const deleteRoutine = useCallback((routineId: string) => {
    setRoutines((prev) => prev.filter((item) => item.id !== routineId));
  }, []);

  const markRoutineRun = useCallback((routineId: string) => {
    const nowIso = new Date().toISOString();
    setRoutines((prev) =>
      prev.map((item) => (item.id === routineId ? { ...item, lastRunAt: nowIso } : item))
    );
  }, []);

  const restoreStarterRoutines = useCallback(() => {
    setRoutines((prev) => {
      const existingIds = new Set(prev.map((r) => r.id));
      const missingStarters = STARTER_SMART_ROUTINES.filter((s) => !existingIds.has(s.id));
      return [...prev, ...missingStarters];
    });
  }, []);

  return {
    routines,
    createRoutine,
    updateRoutine,
    deleteRoutine,
    markRoutineRun,
    restoreStarterRoutines,
  };
}
