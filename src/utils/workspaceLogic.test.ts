import test from 'node:test';
import assert from 'node:assert/strict';
import { GOOGLE_SERVICES, GROUNDING_SOURCES, NAVIGATION_VIEWS } from '../data/googleServices';
import {
  buildCommandPaletteItems,
  computeServiceStatus,
  countEnabledServices,
  filterServices,
  resolveInitialTheme,
  toggleServiceId,
} from './workspaceLogic';

test('registry contains exact 13 enabled Google services and 2 grounding sources', () => {
  assert.equal(GOOGLE_SERVICES.length, 13);
  assert.equal(GROUNDING_SOURCES.length, 2);

  const ids = GOOGLE_SERVICES.map((s) => s.id);
  const expected = [
    'gmail',
    'calendar',
    'meet',
    'chat',
    'contacts',
    'drive',
    'docs',
    'sheets',
    'slides',
    'forms',
    'keep',
    'tasks',
    'maps',
  ];
  assert.deepEqual(ids, expected);
});

test('resolveInitialTheme defaults to light and respects dark', () => {
  assert.equal(resolveInitialTheme(null), 'light');
  assert.equal(resolveInitialTheme(undefined), 'light');
  assert.equal(resolveInitialTheme('light'), 'light');
  assert.equal(resolveInitialTheme('unexpected'), 'light');
  assert.equal(resolveInitialTheme('dark'), 'dark');
});

test('toggleServiceId adds and removes service ids immutably', () => {
  const base = ['maps', 'gmail'] as const;
  const added = toggleServiceId(base, 'calendar');
  assert.deepEqual(added, ['maps', 'gmail', 'calendar']);
  assert.deepEqual(base, ['maps', 'gmail']);

  const removed = toggleServiceId(added, 'gmail');
  assert.deepEqual(removed, ['maps', 'calendar']);
});

test('computeServiceStatus derives connected, ready, and paused accurately', () => {
  assert.equal(computeServiceStatus({ requiresWorkspaceOAuth: true }, false, true), 'paused');
  assert.equal(computeServiceStatus({ requiresWorkspaceOAuth: true }, true, true), 'connected');
  assert.equal(computeServiceStatus({ requiresWorkspaceOAuth: true }, true, false), 'ready');
  assert.equal(computeServiceStatus({ requiresWorkspaceOAuth: false }, true, true), 'ready');
  assert.equal(computeServiceStatus({ requiresWorkspaceOAuth: false }, false, true), 'paused');
});

test('filterServices filters cleanly across all 4 Prompt 2 categories and search queries', () => {
  assert.equal(filterServices(GOOGLE_SERVICES, 'all', '').length, 13);
  assert.equal(filterServices(GOOGLE_SERVICES, 'communication', '').length, 5);
  assert.equal(filterServices(GOOGLE_SERVICES, 'docs_files', '').length, 5);
  assert.equal(filterServices(GOOGLE_SERVICES, 'notes_tasks', '').length, 2);
  assert.equal(filterServices(GOOGLE_SERVICES, 'location', '').length, 1);

  const sheetsQuery = filterServices(GOOGLE_SERVICES, 'docs_files', 'spreadsheets');
  assert.equal(sheetsQuery.length, 1);
  assert.equal(sheetsQuery[0].id, 'sheets');

  const mismatch = filterServices(GOOGLE_SERVICES, 'communication', 'maps');
  assert.equal(mismatch.length, 0);
});

test('buildCommandPaletteItems returns curated defaults and accurate filtered matches', () => {
  const defaults = buildCommandPaletteItems('', GOOGLE_SERVICES, NAVIGATION_VIEWS);
  assert.ok(defaults.length >= 10);
  assert.equal(defaults[0].targetView, 'home');

  const calendarMatches = buildCommandPaletteItems('calendar', GOOGLE_SERVICES, NAVIGATION_VIEWS);
  assert.ok(calendarMatches.some((item) => item.serviceId === 'calendar'));

  const settingsMatches = buildCommandPaletteItems('settings', GOOGLE_SERVICES, NAVIGATION_VIEWS);
  assert.ok(settingsMatches.some((item) => item.actionId === 'open-settings'));
});

test('countEnabledServices counts only valid enabled services', () => {
  assert.equal(countEnabledServices(GOOGLE_SERVICES, ['maps', 'meet', 'gmail']), 3);
  assert.equal(countEnabledServices(GOOGLE_SERVICES, []), 0);
});
