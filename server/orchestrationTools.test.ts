import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrchestrationTools,
  checkServiceAccess,
  extractMapsPlacesFromSteps,
  extractSearchCitationsFromSteps,
  getFunctionOnlyTools,
  isQuotaRateLimitError,
  parseStreamedFunctionArguments,
  resolveRequiredServicesForTool,
} from './orchestrationTools';
import {
  buildCalendarDateTimes,
  encodeMimeEmailBase64Url,
} from '../src/services/workspaceActions';

test('buildOrchestrationTools pairs google_search with custom functions and excludes direct google_maps', () => {
  const tools = buildOrchestrationTools();
  assert.equal(
    tools.some((t) => t.type === 'google_search'),
    true
  );
  assert.equal(
    tools.some((t) => (t as { type: string }).type === 'google_maps'),
    false
  );
  assert.equal(
    tools.some((t) => t.type === 'function' && t.name === 'search_google_maps'),
    true
  );
  assert.equal(
    tools.some((t) => t.type === 'function' && t.name === 'report_paused_service'),
    true
  );
});

test('resolveRequiredServicesForTool and checkServiceAccess enforce active/paused toggles strictly', () => {
  const calWithMeet = resolveRequiredServicesForTool('calendar_schedule_or_check', {
    action: 'draft_event',
    includeMeet: true,
  });
  assert.deepEqual(calWithMeet, ['calendar', 'meet']);

  const blocked = checkServiceAccess(calWithMeet, ['calendar', 'gmail']);
  assert.equal(blocked.allowed, false);
  assert.deepEqual(blocked.pausedServiceIds, ['meet']);

  const allowed = checkServiceAccess(calWithMeet, ['calendar', 'meet', 'gmail']);
  assert.equal(allowed.allowed, true);
  assert.deepEqual(allowed.pausedServiceIds, []);

  const sheetReq = resolveRequiredServicesForTool('workspace_file_search_or_draft', {
    serviceId: 'sheets',
    action: 'draft_file',
  });
  assert.deepEqual(sheetReq, ['sheets']);
});

test('extractSearchCitationsFromSteps extracts deduplicated safe URLs and drops unsafe schemes', () => {
  const steps = [
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: 'Summary',
          annotations: [
            { type: 'url_citation', url: 'https://workspace.google.com/products/gmail/', title: 'Gmail' },
            { type: 'url_citation', url: 'https://workspace.google.com/products/gmail/', title: 'Gmail Duplicate' },
            { type: 'url_citation', url: 'javascript:alert(1)', title: 'Bad' },
          ],
        },
      ],
    },
  ];
  const citations = extractSearchCitationsFromSteps(steps);
  assert.equal(citations.length, 1);
  assert.equal(citations[0].title, 'Gmail');
  assert.equal(citations[0].sourceType, 'search');
});

test('extractMapsPlacesFromSteps extracts places and review snippets from google_maps_result and place_citation', () => {
  const steps = [
    {
      type: 'google_maps_result',
      result: [
        {
          places: [
            {
              name: 'Blue Bottle Coffee',
              url: 'https://maps.google.com/?cid=12345',
              rating: 4.6,
              address: '66 Mint St, San Francisco, CA',
              review_snippets: [{ text: 'Great pour-over and quiet seating.' }],
            },
          ],
        },
      ],
    },
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: 'Nearby spots',
          annotations: [
            {
              type: 'place_citation',
              name: 'Sightglass Coffee',
              url: 'https://maps.google.com/?cid=99999',
              review_snippets: ['Spacious upstairs loft'],
            },
          ],
        },
      ],
    },
  ];

  const { places, citations } = extractMapsPlacesFromSteps(steps);
  assert.equal(places.length, 2);
  assert.equal(places[0].name, 'Blue Bottle Coffee');
  assert.equal(places[0].rating, '4.6');
  assert.equal(places[0].reviewSnippet, 'Great pour-over and quiet seating.');
  assert.equal(places[1].name, 'Sightglass Coffee');
  assert.equal(citations.length, 2);
  assert.equal(citations[0].sourceType, 'maps');
});

test('encodeMimeEmailBase64Url produces URL-safe base64 without CRLF header injection', () => {
  const encoded = encodeMimeEmailBase64Url({
    to: 'alex@example.com\r\nBcc: evil@example.com',
    subject: 'Coffee Chat',
    body: 'See you at 10am!',
  });
  assert.equal(/[+/=]/.test(encoded), false);
  const decoded = Buffer.from(encoded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.ok(decoded.includes('To: alex@example.com Bcc: evil@example.com\r\n'));
  assert.ok(decoded.includes('Subject: Coffee Chat\r\n'));
  assert.ok(decoded.includes('See you at 10am!'));
});

test('buildCalendarDateTimes guarantees endIso is strictly after startIso', () => {
  const normal = buildCalendarDateTimes('2026-12-20', '10:00', '10:45');
  assert.ok(Date.parse(normal.endIso) > Date.parse(normal.startIso));

  const inverted = buildCalendarDateTimes('2026-12-20', '14:00', '13:00');
  assert.equal(Date.parse(inverted.endIso) - Date.parse(inverted.startIso), 30 * 60 * 1000);
});

test('getFunctionOnlyTools strips google_search while keeping Workspace tools, and isQuotaRateLimitError detects 429s', () => {
  const full = buildOrchestrationTools();
  const fallback = getFunctionOnlyTools(full);
  assert.equal(fallback.some((t) => t.type === 'google_search'), false);
  assert.equal(fallback.length, full.length - 1);
  assert.equal(fallback.some((t) => t.type === 'function' && t.name === 'gmail_search_or_draft'), true);

  assert.equal(isQuotaRateLimitError({ status: 429, message: 'Too many requests' }), true);
  assert.equal(isQuotaRateLimitError(new Error('429 You exceeded your current quota')), true);
  assert.equal(isQuotaRateLimitError({ code: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isQuotaRateLimitError({ status: 400, message: 'Invalid argument' }), false);

  const merged = parseStreamedFunctionArguments({}, [
    '{"action":"create_checklist",',
    '"listTitle":"Prep","tasks":[{"title":"Book room"}]}',
  ]);
  assert.equal(merged.action, 'create_checklist');
  assert.equal(merged.listTitle, 'Prep');
});
