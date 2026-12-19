import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Behavior, Type } from '@google/genai';
import {
  buildLiveManagerSystemInstruction,
  classifyLiveError,
  convertOrchestrationToolsToLiveDeclarations,
  DEFAULT_LIVE_VOICE,
  isAllowedWsOrigin,
  isValidVoiceName,
  LIVE_VOICE_PRESETS,
  resolveVoiceName,
} from './liveTools';

describe('Gemini Live tools and voice configuration', () => {
  it('validates and resolves Gemini voice presets safely', () => {
    assert.ok(LIVE_VOICE_PRESETS.length >= 4);
    assert.equal(isValidVoiceName('Zephyr'), true);
    assert.equal(isValidVoiceName('Aoede'), true);
    assert.equal(isValidVoiceName('UnknownVoice'), false);
    assert.equal(resolveVoiceName('Kore'), 'Kore');
    assert.equal(resolveVoiceName('Invalid'), DEFAULT_LIVE_VOICE);
  });

  it('converts all Workspace orchestration tools and web search into NON_BLOCKING Live declarations', () => {
    const declarations = convertOrchestrationToolsToLiveDeclarations();
    assert.ok(declarations.length >= 11);

    const names = new Set(declarations.map((d) => d.name));
    assert.ok(names.has('search_google_maps'));
    assert.ok(names.has('calendar_schedule_or_check'));
    assert.ok(names.has('gmail_search_or_draft'));
    assert.ok(names.has('report_paused_service'));
    assert.ok(names.has('search_web_info'));

    for (const decl of declarations) {
      assert.equal(
        decl.behavior,
        Behavior.NON_BLOCKING,
        `Tool ${decl.name} must declare Behavior.NON_BLOCKING for Gemini Live`
      );
      assert.equal(decl.parameters?.type, Type.OBJECT);
    }
  });

  it('builds a concise spoken persona honoring active/paused services and recent text history', () => {
    const prompt = buildLiveManagerSystemInstruction({
      activeServices: ['calendar', 'maps', 'meet'],
      workspaceConnected: true,
      userDisplayName: 'Alex',
      currentDateIso: '2026-12-19T12:00:00Z',
      recentHistory: [
        { role: 'user', text: 'Plan my team offsite in San Francisco' },
        { role: 'assistant', text: 'I found three venues near Union Square.' },
      ],
    });

    assert.match(prompt, /NEVER read raw URLs/i);
    assert.match(prompt, /ACTIVE GOOGLE SERVICES \(3\/13\)/);
    assert.match(prompt, /PAUSED GOOGLE SERVICES \(10\)/);
    assert.match(prompt, /report_paused_service/);
    assert.match(prompt, /Plan my team offsite in San Francisco/);
    assert.match(prompt, /Alex/);
  });

  it('classifies 429 quota and API key errors cleanly for graceful fallback', () => {
    const quota = classifyLiveError({ status: 429, message: 'RESOURCE_EXHAUSTED: quota exceeded' });
    assert.equal(quota.code, 'LIVE_QUOTA_REACHED');
    assert.equal(quota.shouldFallbackToStandard, true);

    const closeCap = classifyLiveError('', 1013, 'Too many concurrent sessions');
    assert.equal(closeCap.code, 'LIVE_QUOTA_REACHED');
    assert.equal(closeCap.shouldFallbackToStandard, true);

    const missingKey = classifyLiveError({ code: 'API_KEY_MISSING', message: 'API key missing' });
    assert.equal(missingKey.code, 'API_KEY_MISSING');
    assert.equal(missingKey.shouldFallbackToStandard, false);
  });

  it('validates WebSocket Origin headers against Host and loopback safely', () => {
    assert.equal(isAllowedWsOrigin('http://localhost:3000', 'localhost:3000'), true);
    assert.equal(isAllowedWsOrigin('http://127.0.0.1:3000', 'localhost:3000'), true);
    assert.equal(isAllowedWsOrigin('https://my-app.run.app', 'my-app.run.app'), true);
    assert.equal(isAllowedWsOrigin('https://evil.example.com', 'my-app.run.app'), false);
    assert.equal(isAllowedWsOrigin(undefined, 'localhost:3000'), true);
  });
});
