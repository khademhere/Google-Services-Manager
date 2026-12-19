import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToInt16,
  computeRmsAmplitude,
  downsampleFloat32ToInt16Pcm,
  getLiveWebSocketUrl,
  int16PcmToFloat32,
  int16ToBase64,
  LIVE_INPUT_SAMPLE_RATE,
  stripMarkdownForSpeech,
} from './pcmAudio';

describe('PCM16 audio conversion and speech utilities', () => {
  it('downsamples 48kHz Float32 audio to 16kHz Int16 PCM accurately', () => {
    // 480 samples at 48kHz = 10ms -> 160 samples at 16kHz
    const input = new Float32Array(480);
    input.fill(0.5);

    const pcm = downsampleFloat32ToInt16Pcm(input, 48000, LIVE_INPUT_SAMPLE_RATE);
    assert.equal(pcm.length, 160);
    assert.ok(pcm[0] > 16000 && pcm[0] < 16600);
  });

  it('round-trips Int16 PCM through base64 and Float32 cleanly', () => {
    const original = new Int16Array([-32768, -16384, 0, 12345, 32767]);
    const b64 = int16ToBase64(original);
    assert.ok(b64.length > 0);

    const decoded = base64ToInt16(b64);
    assert.deepEqual(Array.from(decoded), Array.from(original));

    const floatArr = int16PcmToFloat32(decoded);
    assert.equal(floatArr.length, original.length);
    assert.equal(floatArr[0], -1);
    assert.equal(floatArr[2], 0);
    assert.ok(Math.abs(floatArr[4] - 0.99997) < 0.001);
  });

  it('computes bounded RMS amplitude for silence and active signal', () => {
    const silence = new Float32Array(128);
    assert.equal(computeRmsAmplitude(silence), 0);

    const loud = new Float32Array(128);
    loud.fill(0.5);
    assert.ok(Math.abs(computeRmsAmplitude(loud) - 0.5) < 0.001);
  });

  it('strips URLs, markdown symbols, code blocks, and tables for natural speech readback', () => {
    const raw = `
## Summary
I drafted your **Calendar invite** and checked [Blue Bottle Coffee](https://maps.google.com/?q=blue+bottle).
Visit https://example.com/raw-link for details.
| Place | Rating |
| --- | --- |
| Blue Bottle | 4.7 |
\`\`\`json
{"id":"123"}
\`\`\`
`;
    const clean = stripMarkdownForSpeech(raw);
    assert.ok(clean.includes('Calendar invite'));
    assert.ok(clean.includes('Blue Bottle Coffee'));
    assert.equal(clean.includes('https://'), false);
    assert.equal(clean.includes('```'), false);
    assert.equal(clean.includes('| Place |'), false);
  });

  it('builds ws and wss Live WebSocket URLs matching page protocol', () => {
    assert.equal(
      getLiveWebSocketUrl({ protocol: 'http:', host: 'localhost:3000' }),
      'ws://localhost:3000/api/live'
    );
    assert.equal(
      getLiveWebSocketUrl({ protocol: 'https:', host: 'app.example.com' }),
      'wss://app.example.com/api/live'
    );
  });
});
