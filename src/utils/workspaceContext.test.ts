import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActivityHistoryEntry, ChatMessage, ChatSessionRecord } from '../types/chat';
import {
  buildRoutineExecutionPlan,
  buildSessionContextSnapshot,
  filterActivityEntries,
  generateSessionTitle,
  groupActivityEntriesByDate,
  matchRoutineFromUserText,
  safeWriteStorageJson,
  sanitizeSessionsForStorage,
  STARTER_SMART_ROUTINES,
} from './workspaceContext';

test('STARTER_SMART_ROUTINES ships the 4 expected Google Workspace routines', () => {
  assert.equal(STARTER_SMART_ROUTINES.length, 4);
  const names = STARTER_SMART_ROUTINES.map((r) => r.name);
  assert.deepEqual(names, [
    'Plan My Day',
    'Prep for Next Meet',
    'Travel & Route Brief',
    'Workspace Digest',
  ]);
});

test('matchRoutineFromUserText matches exact names, trigger phrases, and natural voice triggers', () => {
  assert.equal(
    matchRoutineFromUserText('Run Plan My Day', STARTER_SMART_ROUTINES)?.id,
    'plan-my-day'
  );
  assert.equal(
    matchRoutineFromUserText('Hey Manager, prep for my next Meet!', STARTER_SMART_ROUTINES)?.id,
    'prep-next-meet'
  );
  assert.equal(
    matchRoutineFromUserText('Please start the workspace digest routine', STARTER_SMART_ROUTINES)
      ?.id,
    'workspace-digest'
  );
  assert.equal(
    matchRoutineFromUserText('What is the weather in Tokyo?', STARTER_SMART_ROUTINES),
    null
  );
});

test('buildRoutineExecutionPlan skips paused services cleanly without failing runnable ones', () => {
  const planMyDay = STARTER_SMART_ROUTINES[0]; // calendar, tasks, gmail
  const plan = buildRoutineExecutionPlan(planMyDay, ['calendar', 'tasks']);

  assert.deepEqual(plan.runnableServices, ['calendar', 'tasks']);
  assert.deepEqual(plan.skippedServices, ['gmail']);
  assert.match(plan.promptText, /Google Calendar, Google Tasks/);
  assert.match(plan.promptText, /Gmail is currently paused/);
  assert.match(plan.promptText, /cleanly skip it without failing/);
});

test('generateSessionTitle produces concise 3-5 word titles and extracts routine titles', () => {
  assert.equal(
    generateSessionTitle('Please schedule a Q3 design review with Alex tomorrow at 2pm'),
    'Schedule a Q3 design review'
  );
  assert.equal(
    generateSessionTitle('Execute Smart Routine: "Plan My Day"\nInstructions: ...'),
    'Plan My Day'
  );
  assert.equal(generateSessionTitle('   '), 'New Manager Session');
});

test('buildSessionContextSnapshot extracts pinned services, recent action items, and compact summary', () => {
  const messages: ChatMessage[] = [
    {
      id: 'm1',
      role: 'user',
      content: 'Prep for Q3 sync',
      createdAt: '2026-12-19T10:00:00.000Z',
      focusedServices: ['calendar', 'docs'],
    },
    {
      id: 'm2',
      role: 'assistant',
      content: 'Here is your prep deck and calendar invite.',
      createdAt: '2026-12-19T10:00:05.000Z',
      actionCards: [
        {
          id: 'card_1',
          type: 'workspace_file',
          serviceId: 'docs',
          title: 'Q3 Roadmap Brief',
          status: 'draft_ready',
          deepLinkUrl: 'https://docs.google.com/document/d/abc',
          deepLinkLabel: 'Open in Docs',
          payload: {},
        },
        {
          id: 'card_2',
          type: 'calendar_event',
          serviceId: 'calendar',
          title: 'Q3 Sync Meeting',
          status: 'done',
          deepLinkUrl: 'https://calendar.google.com/event/123',
          deepLinkLabel: 'Open in Calendar',
          payload: {},
        },
      ],
    },
  ];

  const snapshot = buildSessionContextSnapshot(messages, ['calendar']);
  assert.deepEqual(snapshot.pinnedServices, ['calendar']);
  assert.ok(snapshot.touchedServices.includes('calendar'));
  assert.ok(snapshot.touchedServices.includes('docs'));
  assert.equal(snapshot.recentItems.length, 2);
  assert.equal(snapshot.recentItems[0].title, 'Q3 Sync Meeting');
  assert.match(snapshot.compactSummary, /Google Calendar/);
  assert.match(snapshot.compactSummary, /Q3 Roadmap Brief/);
});

test('filterActivityEntries filters by service, source, status, and search query', () => {
  const entries: ActivityHistoryEntry[] = [
    {
      id: 'a1',
      timestamp: '2026-12-19T11:00:00.000Z',
      serviceId: 'gmail',
      actionLabel: 'Drafted follow-up email',
      status: 'draft',
      detail: 'To team@example.com',
      source: 'chat',
    },
    {
      id: 'a2',
      timestamp: '2026-12-19T10:30:00.000Z',
      serviceId: 'calendar',
      actionLabel: 'Created design sync',
      status: 'completed',
      detail: 'With Meet link',
      source: 'voice',
    },
    {
      id: 'a3',
      timestamp: '2026-12-19T09:00:00.000Z',
      serviceId: 'maps',
      actionLabel: 'Google Maps Skipped (Paused)',
      status: 'paused',
      detail: 'Skipped during Travel & Route Brief',
      source: 'routine',
      routineName: 'Travel & Route Brief',
    },
  ];

  assert.equal(
    filterActivityEntries(entries, {
      serviceId: 'all',
      source: 'voice',
      status: 'all',
      searchQuery: '',
    }).length,
    1
  );

  assert.equal(
    filterActivityEntries(entries, {
      serviceId: 'all',
      source: 'all',
      status: 'skipped_error',
      searchQuery: 'route',
    })[0]?.id,
    'a3'
  );

  assert.equal(
    filterActivityEntries(entries, {
      serviceId: 'gmail',
      source: 'chat',
      status: 'draft',
      searchQuery: 'follow-up',
    })[0]?.id,
    'a1'
  );
});

test('groupActivityEntriesByDate partitions Today, Yesterday, and Earlier accurately', () => {
  const refNow = new Date(2026, 11, 19, 15, 0, 0); // Dec 19, 2026 15:00 local
  const todayIso = new Date(2026, 11, 19, 9, 30, 0).toISOString();
  const yesterdayIso = new Date(2026, 11, 18, 14, 0, 0).toISOString();
  const earlierIso = new Date(2026, 11, 15, 11, 0, 0).toISOString();

  const groups = groupActivityEntriesByDate(
    [
      {
        id: '1',
        timestamp: todayIso,
        serviceId: 'gmail',
        actionLabel: 'Today item',
        status: 'completed',
        detail: 'd',
      },
      {
        id: '2',
        timestamp: yesterdayIso,
        serviceId: 'drive',
        actionLabel: 'Yesterday item',
        status: 'completed',
        detail: 'd',
      },
      {
        id: '3',
        timestamp: earlierIso,
        serviceId: 'docs',
        actionLabel: 'Earlier item',
        status: 'draft',
        detail: 'd',
      },
    ],
    refNow
  );

  assert.deepEqual(
    groups.map((g) => g.label),
    ['Today', 'Yesterday', 'Earlier']
  );
  assert.equal(groups[0].entries[0].id, '1');
  assert.equal(groups[1].entries[0].id, '2');
  assert.equal(groups[2].entries[0].id, '3');
});

test('sanitizeSessionsForStorage strips raw base64 blobs while preserving Action Cards', () => {
  const sessions: ChatSessionRecord[] = [
    {
      id: 'sess_1',
      title: 'Receipt Analysis',
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:01:00.000Z',
      pinnedServices: ['sheets'],
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'Log this receipt',
          createdAt: '2026-12-19T10:00:00.000Z',
          attachments: [
            {
              id: 'img1',
              name: 'receipt.png',
              mimeType: 'image/png',
              base64Data: 'SUPER_LARGE_BASE64_DATA',
              previewUrl: 'data:image/png;base64,SUPER_LARGE_BASE64_DATA',
              sizeBytes: 250000,
            },
          ],
        },
      ],
    },
  ];

  const sanitized = sanitizeSessionsForStorage(sessions);
  assert.equal(sanitized[0].messages[0].attachments?.[0].name, 'receipt.png');
  assert.equal(sanitized[0].messages[0].attachments?.[0].base64Data, '');
  assert.equal(sanitized[0].messages[0].attachments?.[0].previewUrl, '');
});

test('safeWriteStorageJson falls back progressively on simulated QuotaExceededError', () => {
  let savedValue = '';
  const mockStorage = {
    getItem: () => savedValue || null,
    setItem: (_k: string, val: string) => {
      if (val.length > 60) {
        throw new Error('QuotaExceededError');
      }
      savedValue = val;
    },
  };

  const ok = safeWriteStorageJson(
    mockStorage,
    'test_key',
    ['item-one-long', 'item-two-long', 'item-three-long', 'item-four-long'],
    [(arr) => arr.slice(0, 2), (arr) => arr.slice(0, 1)]
  );

  assert.equal(ok, true);
  assert.deepEqual(JSON.parse(savedValue), ['item-one-long', 'item-two-long']);
});
