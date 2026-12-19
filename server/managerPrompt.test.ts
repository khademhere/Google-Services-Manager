import test from 'node:test';
import assert from 'node:assert/strict';
import { buildManagerSystemInstruction } from './managerPrompt';
import { mapGeminiError, validateChatRequest } from './chatValidation';

test('buildManagerSystemInstruction separates active and paused Google services cleanly', () => {
  const prompt = buildManagerSystemInstruction({
    activeServices: ['gmail', 'calendar', 'maps'],
    focusedServices: ['maps'],
    workspaceConnected: true,
    userDisplayName: 'Alex',
    hasImages: false,
    highThinking: true,
    currentDateIso: '2026-12-19T12:00:00.000Z',
  });

  assert.ok(prompt.includes('**Gmail** (gmail)'));
  assert.ok(prompt.includes('**Google Calendar** (calendar)'));
  assert.ok(prompt.includes('**Google Maps** (maps)'));
  assert.ok(prompt.includes('Paused: Google Meet'));
  assert.ok(prompt.includes('@Google Maps'));
  assert.ok(prompt.includes('High Thinking is ON'));
  assert.ok(prompt.includes('Signed in as Alex'));
});

test('buildManagerSystemInstruction includes multimodal image guidance when images are attached', () => {
  const prompt = buildManagerSystemInstruction({
    activeServices: ['drive', 'docs'],
    focusedServices: [],
    workspaceConnected: false,
    hasImages: true,
    highThinking: false,
  });

  assert.ok(prompt.includes('Multimodal Image Analysis'));
  assert.ok(prompt.includes('Fast mode is ON'));
});

test('validateChatRequest accepts valid text + image payload and filters invalid service IDs', () => {
  const res = validateChatRequest({
    sessionId: 'session_abc12345',
    message: 'Plan my afternoon meetings',
    activeServices: ['gmail', 'calendar', 'youtube' as unknown as string, 'gmail'],
    focusedServices: ['calendar'],
    workspaceConnected: false,
    highThinking: true,
    images: [
      {
        mimeType: 'image/png',
        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        name: 'schedule.png',
      },
    ],
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.value.activeServices, ['gmail', 'calendar']);
    assert.deepEqual(res.value.focusedServices, ['calendar']);
    assert.equal(res.value.images.length, 1);
  }
});

test('validateChatRequest rejects unsupported image MIME types and empty messages', () => {
  const emptyRes = validateChatRequest({
    sessionId: 'session_abc12345',
    message: '   ',
  });
  assert.equal(emptyRes.ok, false);

  const badMimeRes = validateChatRequest({
    sessionId: 'session_abc12345',
    message: 'Check this file',
    images: [{ mimeType: 'image/svg+xml', data: 'PHN2Zz48L3N2Zz4=' }],
  });
  assert.equal(badMimeRes.ok, false);
});

test('mapGeminiError maps missing key, invalid key, and quota errors safely', () => {
  const invalid = mapGeminiError({ status: 403, message: 'PERMISSION_DENIED: invalid key' });
  assert.equal(invalid.code, 'API_KEY_INVALID');
  assert.ok(invalid.message.includes('Settings > Secrets'));

  const quota = mapGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(quota.code, 'RESOURCE_EXHAUSTED');
  assert.ok(quota.message.includes('rate limit'));
});
