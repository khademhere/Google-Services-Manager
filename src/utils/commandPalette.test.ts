import assert from 'node:assert/strict';
import test from 'node:test';
import { GOOGLE_SERVICES, NAVIGATION_VIEWS } from '../data/googleServices';
import type { ChatSessionRecord } from '../types/chat';
import { STARTER_SMART_ROUTINES } from './workspaceContext';
import {
  buildGlobalPaletteGroups,
  flattenPaletteGroups,
  KEYBOARD_SHORTCUT_GROUPS,
  shouldIgnoreGlobalShortcut,
} from './commandPalette';

const MOCK_SESSIONS: ChatSessionRecord[] = [
  {
    id: 'sess-1',
    title: 'Q3 Roadmap Sync',
    createdAt: '2026-12-19T08:00:00.000Z',
    updatedAt: '2026-12-19T08:15:00.000Z',
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'Prepare Q3 roadmap doc',
        createdAt: '2026-12-19T08:00:00.000Z',
      },
    ],
    pinnedServices: ['docs', 'drive'],
  },
  {
    id: 'sess-2',
    title: 'Client Dinner Logistics',
    createdAt: '2026-12-18T18:00:00.000Z',
    updatedAt: '2026-12-18T18:20:00.000Z',
    messages: [
      {
        id: 'm2',
        role: 'user',
        content: 'Find Italian spots near Union Square',
        createdAt: '2026-12-18T18:00:00.000Z',
      },
    ],
    pinnedServices: ['maps', 'calendar'],
  },
];

function makeContext(overrides: Partial<Parameters<typeof buildGlobalPaletteGroups>[1]> = {}) {
  return {
    services: GOOGLE_SERVICES,
    enabledServiceIds: GOOGLE_SERVICES.map((s) => s.id),
    views: NAVIGATION_VIEWS,
    routines: STARTER_SMART_ROUTINES,
    sessions: MOCK_SESSIONS,
    activeSessionId: 'sess-1',
    activeView: 'home' as const,
    theme: 'light' as const,
    highThinkingEnabled: true,
    isVoiceOpen: false,
    ...overrides,
  };
}

test('buildGlobalPaletteGroups returns all 5 groups and all 13 Google Services on empty query', () => {
  const groups = buildGlobalPaletteGroups('', makeContext());
  const ids = groups.map((g) => g.id);

  assert.deepEqual(ids, ['routines', 'actions', 'views', 'sessions', 'services']);

  const servicesGroup = groups.find((g) => g.id === 'services');
  assert.ok(servicesGroup);
  assert.equal(servicesGroup.items.length, 13);

  const flat = flattenPaletteGroups(groups);
  assert.equal(
    flat.length,
    groups.reduce((sum, g) => sum + g.items.length, 0)
  );
});

test('buildGlobalPaletteGroups filters routines, services, sessions, and actions accurately', () => {
  // Search for a routine trigger phrase
  const routineGroups = buildGlobalPaletteGroups('plan my day', makeContext());
  const routineFlat = flattenPaletteGroups(routineGroups);
  assert.ok(routineFlat.some((item) => item.kind === 'routine' && item.label === 'Plan My Day'));

  // Search for a paused Google service
  const pausedContext = makeContext({
    enabledServiceIds: GOOGLE_SERVICES.filter((s) => s.id !== 'sheets').map((s) => s.id),
  });
  const sheetsGroups = buildGlobalPaletteGroups('sheets', pausedContext);
  const sheetsItem = flattenPaletteGroups(sheetsGroups).find((i) => i.serviceId === 'sheets');
  assert.ok(sheetsItem);
  assert.equal(sheetsItem.badge, 'Paused');

  // Search for a past session title
  const sessionGroups = buildGlobalPaletteGroups('client dinner', makeContext());
  const sessionItem = flattenPaletteGroups(sessionGroups).find((i) => i.kind === 'session');
  assert.ok(sessionItem);
  assert.equal(sessionItem.sessionId, 'sess-2');

  // Search for Live Voice quick action
  const voiceGroups = buildGlobalPaletteGroups('voice', makeContext());
  assert.ok(flattenPaletteGroups(voiceGroups).some((i) => i.actionId === 'toggle-voice'));

  // Unmatched query yields empty groups (UI presents Ask Manager fallback)
  const emptyGroups = buildGlobalPaletteGroups('xyzzy-unique-prompt-text', makeContext());
  assert.equal(emptyGroups.length, 0);
});

test('shouldIgnoreGlobalShortcut blocks editable inputs and permits neutral elements', () => {
  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'INPUT' }), true);
  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'textarea' }), true);
  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'SELECT' }), true);
  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(
    shouldIgnoreGlobalShortcut({ tagName: 'DIV', getAttribute: () => 'textbox' }),
    true
  );

  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'DIV' }), false);
  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'BUTTON' }), false);
  assert.equal(shouldIgnoreGlobalShortcut({ tagName: 'BODY' }), false);
  assert.equal(shouldIgnoreGlobalShortcut(null), false);
});

test('KEYBOARD_SHORTCUT_GROUPS includes Ctrl+K, /, ?, Esc, Ctrl+Shift+N, and Ctrl+Shift+V', () => {
  const allKeyCombos = KEYBOARD_SHORTCUT_GROUPS.flatMap((g) =>
    g.items.map((item) => item.keys.join('+'))
  );
  assert.ok(allKeyCombos.includes('Ctrl+K'));
  assert.ok(allKeyCombos.includes('/'));
  assert.ok(allKeyCombos.includes('?'));
  assert.ok(allKeyCombos.includes('Esc'));
  assert.ok(allKeyCombos.includes('Ctrl+Shift+N'));
  assert.ok(allKeyCombos.includes('Ctrl+Shift+V'));
});
