import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createChatSessionId,
  getSafeExternalUrl,
  parseSseBuffer,
  validateImageFileMetadata,
} from './chatStreamParser';

test('parseSseBuffer parses complete SSE events and preserves partial trailing chunks', () => {
  const chunk1 =
    'data: {"type":"thinking_start"}\n\n' +
    'data: {"type":"thought_delta","text":"Checking Calendar "}\n\n' +
    'data: {"type":"text_delta","text":"Here is ';

  const first = parseSseBuffer(chunk1);
  assert.equal(first.events.length, 2);
  assert.equal(first.events[0].type, 'thinking_start');
  assert.deepEqual(first.events[1], { type: 'thought_delta', text: 'Checking Calendar ' });
  assert.equal(first.remainder, 'data: {"type":"text_delta","text":"Here is ');

  const second = parseSseBuffer(first.remainder + 'your plan."}\n\ndata: {"type":"done","thinkingMode":"high","hasThoughtSummary":true}\n\n');
  assert.equal(second.events.length, 2);
  assert.deepEqual(second.events[0], { type: 'text_delta', text: 'Here is your plan.' });
  assert.deepEqual(second.events[1], {
    type: 'done',
    thinkingMode: 'high',
    hasThoughtSummary: true,
  });
  assert.equal(second.remainder, '');
});

test('getSafeExternalUrl allows only http and https links and blocks javascript/data schemes', () => {
  assert.equal(getSafeExternalUrl('https://calendar.google.com/event'), 'https://calendar.google.com/event');
  assert.equal(getSafeExternalUrl('http://example.com'), 'http://example.com/');
  assert.equal(getSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(getSafeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(getSafeExternalUrl(''), null);
});

test('validateImageFileMetadata accepts valid PNG/JPEG and rejects SVG or oversized files', () => {
  assert.equal(
    validateImageFileMetadata({ name: 'receipt.png', type: 'image/png', size: 120_000 }),
    null
  );
  assert.ok(
    validateImageFileMetadata({ name: 'bad.svg', type: 'image/svg+xml', size: 1024 })?.includes(
      'not a supported image format'
    )
  );
  assert.ok(
    validateImageFileMetadata({ name: 'huge.jpg', type: 'image/jpeg', size: 8 * 1024 * 1024 })?.includes(
      'exceeds the 5 MB'
    )
  );
});

test('createChatSessionId generates valid server-compatible session IDs', () => {
  const id = createChatSessionId();
  assert.match(id, /^[a-zA-Z0-9_-]{8,64}$/);
});
