import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getGeminiClient } from './server/geminiClient';
import { buildManagerSystemInstruction } from './server/managerPrompt';
import {
  mapGeminiError,
  validateChatRequest,
  type ValidatedChatRequest,
} from './server/chatValidation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MANAGER_MODEL = 'gemini-helium';
const SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_SESSIONS = 500;

interface StoredSession {
  lastInteractionId: string;
  updatedAt: number;
}

const sessionStore = new Map<string, StoredSession>();

function pruneSessions(): void {
  const now = Date.now();
  for (const [id, entry] of sessionStore.entries()) {
    if (now - entry.updatedAt > SESSION_TTL_MS) {
      sessionStore.delete(id);
    }
  }
  while (sessionStore.size > MAX_SESSIONS) {
    const oldestKey = sessionStore.keys().next().value;
    if (!oldestKey) break;
    sessionStore.delete(oldestKey);
  }
}

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function buildCurrentUserContentBlocks(reqData: ValidatedChatRequest) {
  const blocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  for (const img of reqData.images) {
    blocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.data,
    });
  }

  const effectiveText =
    reqData.message ||
    (reqData.images.length > 1
      ? 'Analyze these attached images and outline actionable next steps across my enabled Google services.'
      : 'Analyze this attached image and outline actionable next steps across my enabled Google services.');

  blocks.push({
    type: 'text',
    text: effectiveText,
  });

  return blocks;
}

function buildStatelessReplayInput(reqData: ValidatedChatRequest) {
  const turns: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const h of reqData.history) {
    if (h.role === 'user') {
      turns.push({
        type: 'user_input',
        content: [{ type: 'text', text: h.text }],
      });
    } else {
      turns.push({
        type: 'model_output',
        content: [{ type: 'text', text: h.text }],
      });
    }
  }

  turns.push({
    type: 'user_input',
    content: buildCurrentUserContentBlocks(reqData),
  });

  return turns;
}

function extractThoughtSummaryFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      summary?: Array<{ type?: string; text?: string }>;
    };
    if (typed.type === 'thought' && Array.isArray(typed.summary)) {
      const text = typed.summary
        .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text as string)
        .join('');
      if (text.trim()) {
        chunks.push(text.trim());
      }
    }
  }
  return chunks.join('\n\n');
}

function extractOutputTextFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    };
    if (typed.type === 'model_output' && Array.isArray(typed.content)) {
      for (const part of typed.content) {
        if (part && part.type === 'text' && typeof part.text === 'string') {
          chunks.push(part.text);
        }
      }
    }
  }
  return chunks.join('');
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '24mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'google-services-manager' });
  });

  app.post('/api/manager/chat', async (req: Request, res: Response) => {
    const validation = validateChatRequest(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error, code: 'INVALID_REQUEST' });
      return;
    }

    const data = validation.value;
    pruneSessions();

    if (data.resetSession) {
      sessionStore.delete(data.sessionId);
    }

    // Set SSE streaming headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
      }
    });

    try {
      const ai = getGeminiClient();

      const systemInstruction = buildManagerSystemInstruction({
        activeServices: data.activeServices,
        focusedServices: data.focusedServices,
        workspaceConnected: data.workspaceConnected,
        userDisplayName: data.userDisplayName,
        hasImages: data.images.length > 0,
        highThinking: data.highThinking,
        currentDateIso: new Date().toISOString(),
      });

      const generationConfig = data.highThinking
        ? ({
            thinking_level: 'high',
            thinking_summaries: 'auto',
          } as const)
        : ({
            thinking_level: 'minimal',
            thinking_summaries: 'none',
          } as const);

      const stored = !data.resetSession ? sessionStore.get(data.sessionId) : undefined;

      const openInteractionStream = async (usePreviousInteraction: boolean) => {
        if (usePreviousInteraction && stored?.lastInteractionId) {
          return ai.interactions.create({
            model: MANAGER_MODEL,
            input: buildCurrentUserContentBlocks(data),
            previous_interaction_id: stored.lastInteractionId,
            system_instruction: systemInstruction,
            generation_config: generationConfig,
            stream: true,
          });
        }

        const inputPayload =
          data.history.length > 0
            ? buildStatelessReplayInput(data)
            : buildCurrentUserContentBlocks(data);

        return ai.interactions.create({
          model: MANAGER_MODEL,
          input: inputPayload,
          system_instruction: systemInstruction,
          generation_config: generationConfig,
          stream: true,
        });
      };

      let stream;
      try {
        stream = await openInteractionStream(Boolean(stored?.lastInteractionId));
      } catch (initialErr) {
        // If a server-stored previous_interaction_id expired (400/404), seamlessly replay stateless history
        const status = (initialErr as { status?: number } | null)?.status;
        if (stored?.lastInteractionId && (status === 400 || status === 404)) {
          sessionStore.delete(data.sessionId);
          stream = await openInteractionStream(false);
        } else {
          throw initialErr;
        }
      }

      let nextInteractionId = '';
      let emittedThinkingStart = false;
      let streamedThoughtChars = 0;
      let streamedTextChars = 0;

      if (data.highThinking) {
        emittedThinkingStart = true;
        writeSseEvent(res, { type: 'thinking_start' });
      }

      for await (const event of stream) {
        if (clientAborted || res.writableEnded || res.destroyed) {
          break;
        }

        if (event.event_type === 'interaction.created') {
          if (event.interaction?.id) {
            nextInteractionId = event.interaction.id;
          }
        } else if (event.event_type === 'step.start') {
          const stepType = (event as { step?: { type?: string } }).step?.type;
          if (stepType === 'thought' && !emittedThinkingStart) {
            emittedThinkingStart = true;
            writeSseEvent(res, { type: 'thinking_start' });
          }
        } else if (event.event_type === 'step.delta') {
          const delta = event.delta as {
            type?: string;
            text?: string;
            content?: { type?: string; text?: string };
          };
          if (delta.type === 'thought_summary') {
            if (!emittedThinkingStart) {
              emittedThinkingStart = true;
              writeSseEvent(res, { type: 'thinking_start' });
            }
            const thoughtText =
              delta.content?.type === 'text' && typeof delta.content.text === 'string'
                ? delta.content.text
                : '';
            if (thoughtText) {
              streamedThoughtChars += thoughtText.length;
              writeSseEvent(res, { type: 'thought_delta', text: thoughtText });
            }
          } else if (delta.type === 'text' && typeof delta.text === 'string' && delta.text) {
            streamedTextChars += delta.text.length;
            writeSseEvent(res, { type: 'text_delta', text: delta.text });
          }
        } else if (event.event_type === 'interaction.completed') {
          if (event.interaction?.id) {
            nextInteractionId = event.interaction.id;
          }

          // Fallback extraction if completed interaction carries thought summary or text not emitted as deltas
          if (streamedThoughtChars === 0 && data.highThinking) {
            const finalThought = extractThoughtSummaryFromSteps(event.interaction?.steps);
            if (finalThought) {
              streamedThoughtChars += finalThought.length;
              writeSseEvent(res, { type: 'thought_delta', text: finalThought });
            }
          }

          if (streamedTextChars === 0) {
            const fallbackText = extractOutputTextFromSteps(event.interaction?.steps);
            if (fallbackText) {
              streamedTextChars += fallbackText.length;
              writeSseEvent(res, { type: 'text_delta', text: fallbackText });
            }
          }
        } else if (event.event_type === 'error') {
          const streamErr = (event as { error?: { message?: string } }).error;
          throw new Error(streamErr?.message || 'Gemini stream error');
        }
      }

      if (!clientAborted && nextInteractionId) {
        sessionStore.set(data.sessionId, {
          lastInteractionId: nextInteractionId,
          updatedAt: Date.now(),
        });
      }

      if (!clientAborted) {
        writeSseEvent(res, {
          type: 'done',
          thinkingMode: data.highThinking ? 'high' : 'fast',
          hasThoughtSummary: streamedThoughtChars > 0,
        });
      }
    } catch (error) {
      if (!clientAborted) {
        const mapped = mapGeminiError(error);
        writeSseEvent(res, {
          type: 'error',
          code: mapped.code,
          message: mapped.message,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Google Services Manager server running at http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Google Services Manager server:', err);
  process.exit(1);
});
