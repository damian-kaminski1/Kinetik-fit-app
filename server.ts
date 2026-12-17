import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Dedicated v1beta client for Gemini Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Nano Banana 3 (gemini-nano-banana-3) layered SVG generation
const imageBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface LiveInitContext {
  planTitle?: string;
  calories?: number;
  calorieGoal?: number;
  steps?: number;
  stepGoal?: number;
  voiceName?: string;
  exercises?: Array<{
    name: string;
    sets: number;
    reps: number;
    weightKg: number;
    completedSets: number;
  }>;
}

const ALLOWED_VOICES = new Set(['Zephyr', 'Puck', 'Kore', 'Fenrir', 'Charon']);
const ALLOWED_ASPECT_RATIOS = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);

function buildCoachInstruction(ctx?: LiveInitContext): string {
  const planTitle = typeof ctx?.planTitle === 'string' ? ctx.planTitle.slice(0, 80) : 'Trening dnia';
  const calories = typeof ctx?.calories === 'number' ? Math.round(ctx.calories) : 0;
  const calorieGoal = typeof ctx?.calorieGoal === 'number' ? Math.round(ctx.calorieGoal) : 650;
  const steps = typeof ctx?.steps === 'number' ? Math.round(ctx.steps) : 0;
  const stepGoal = typeof ctx?.stepGoal === 'number' ? Math.round(ctx.stepGoal) : 10000;

  const exerciseSummary = Array.isArray(ctx?.exercises) && ctx.exercises.length > 0
    ? ctx.exercises
        .slice(0, 20)
        .map(
          (ex) =>
            `- ${String(ex.name).slice(0, 80)}: ${Number(ex.sets)} serie x ${Number(ex.reps)} powt.${
              Number(ex.weightKg) > 0 ? ` (${Number(ex.weightKg)} kg)` : ''
            }, ukończono ${Number(ex.completedSets)}/${Number(ex.sets)}`
        )
        .join('\n')
    : 'Brak zapisanych ćwiczeń na dzisiaj.';

  return [
    'Jesteś Kinetik AI — osobistym, rzeczowym i wspierającym trenerem fitness premium w aplikacji iOS.',
    'Odpowiadaj zwięźle, naturalnie i konkretnie po polsku (chyba że użytkownik mówi po angielsku).',
    'Pomagaj w technice ćwiczeń, doborze serii i powtórzeń, tempie, regeneracji oraz motywacji.',
    `Aktualny kontekst użytkownika:`,
    `Plan dnia: ${planTitle}`,
    `Spalone kalorie: ${calories} / ${calorieGoal} kcal`,
    `Kroki: ${steps} / ${stepGoal}`,
    `Ćwiczenia na dziś:\n${exerciseSummary}`,
  ].join('\n');
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('api key')) {
    return {
      status: 403,
      message: 'Brak uprawnień lub nieprawidłowy klucz API. Sprawdź klucz Gemini w panelu Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Przekroczono limit bezpłatnego planu lub wymagany jest płatny klucz API dla modelu gemini-nano-banana-3. Wybierz klucz z aktywnymi rozliczeniami w Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Model jest niedostępny dla obecnej konfiguracji: ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || 'Wystąpił błąd podczas komunikacji z Gemini API.',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Editable Layered SVG generation via Nano Banana 3 (gemini-nano-banana-3, v1beta)
  app.post('/api/svg-layers', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(403).json({
          error: 'Brak klucza GEMINI_API_KEY po stronie serwera. Skonfiguruj klucz w Settings > Secrets.',
        });
        return;
      }

      const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!rawPrompt || rawPrompt.length > 600) {
        res.status(400).json({ error: 'Podaj opis grafiki (od 1 do 600 znaków).' });
        return;
      }

      const requestedRatio = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : '3:4';
      const aspectRatio = ALLOWED_ASPECT_RATIOS.has(requestedRatio) ? requestedRatio : '3:4';

      const styledPrompt = [
        'Create a clean, minimalist iOS premium fitness vector graphic with distinct named <g> layers (background, geometry, icon, typography) and editable <text> elements.',
        'Apple Fitness minimalist aesthetic, sharp geometric lines, balanced negative space, crisp typography.',
        `Subject: ${rawPrompt}`,
      ].join(' ');

      const interaction = await imageBetaAi.interactions.create(
        {
          model: 'gemini-nano-banana-3',
          input: styledPrompt,
          response_format: {
            type: 'image',
            aspect_ratio: aspectRatio as '1:1' | '3:4' | '4:3' | '9:16' | '16:9',
          },
          generation_config: {
            image_config: { task: 'svg_layering' },
            thinking_level: 'medium',
          },
          store: false,
        },
        { timeout: 300_000 }
      );

      let svgMarkup = '';
      let previewDataUrl: string | null = null;

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'image' && block.data) {
              const mime = (block.mime_type || '').toLowerCase();
              if (mime.includes('svg')) {
                svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
              } else if (!previewDataUrl) {
                previewDataUrl = `data:${block.mime_type || 'image/png'};base64,${block.data}`;
              }
            }
          }
        }
      }

      if (!svgMarkup && interaction.output_image?.data) {
        const mime = (interaction.output_image.mime_type || '').toLowerCase();
        if (mime.includes('svg')) {
          svgMarkup = Buffer.from(interaction.output_image.data, 'base64').toString('utf-8');
        } else if (!previewDataUrl) {
          previewDataUrl = `data:${interaction.output_image.mime_type || 'image/png'};base64,${interaction.output_image.data}`;
        }
      }

      if (!svgMarkup) {
        res.status(502).json({
          error: 'Model nie zwrócił warstwy image/svg+xml dla tego zapytania. Spróbuj bardziej konkretnego opisu grafiki wektorowej.',
          previewDataUrl,
        });
        return;
      }

      res.json({ svg: svgMarkup, previewDataUrl });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const server = http.createServer(app);

  // WebSocket bridge for Gemini Live API (gemini-4-live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (reqUrl.startsWith('/api/live-coach')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isConnecting = false;
    let isClosed = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const closeLiveSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    };

    const connectGeminiLive = async (ctx?: LiveInitContext) => {
      if (isConnecting || liveSession || isClosed) return;
      if (!process.env.GEMINI_API_KEY) {
        sendSafe({
          type: 'error',
          message: 'Brak klucza GEMINI_API_KEY na serwerze. Sprawdź panel Settings > Secrets.',
        });
        return;
      }

      isConnecting = true;
      const requestedVoice = typeof ctx?.voiceName === 'string' && ALLOWED_VOICES.has(ctx.voiceName)
        ? ctx.voiceName
        : 'Zephyr';

      try {
        const session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: requestedVoice },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: buildCoachInstruction(ctx),
          },
          callbacks: {
            onopen: () => {
              sendSafe({ type: 'ready' });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (!content) return;

              if (content.inputTranscription?.text) {
                sendSafe({ type: 'inputTranscript', text: content.inputTranscription.text });
              }
              if (content.outputTranscription?.text) {
                sendSafe({ type: 'outputTranscript', text: content.outputTranscription.text });
              }
              if (content.interrupted) {
                sendSafe({ type: 'interrupted' });
              }
              for (const part of content.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendSafe({ type: 'audio', data: part.inlineData.data });
                }
              }
              if (content.turnComplete) {
                sendSafe({ type: 'turnComplete' });
              }
            },
            onerror: (err: unknown) => {
              const formatted = formatGeminiError(err);
              sendSafe({ type: 'error', message: formatted.message });
            },
            onclose: () => {
              liveSession = null;
              sendSafe({ type: 'closed' });
            },
          },
        });

        if (isClosed) {
          session.close();
          return;
        }
        liveSession = session;
      } catch (err) {
        const formatted = formatGeminiError(err);
        sendSafe({ type: 'error', message: formatted.message });
      } finally {
        isConnecting = false;
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          context?: LiveInitContext;
          data?: string;
          text?: string;
        };

        if (msg.type === 'init') {
          await connectGeminiLive(msg.context);
          return;
        }

        if (msg.type === 'context' && liveSession && msg.context) {
          liveSession.sendContextUpdate({
            systemInstruction: buildCoachInstruction(msg.context),
          });
          return;
        }

        if (msg.type === 'audio' && typeof msg.data === 'string' && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }

        if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim() && liveSession) {
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 500),
          });
        }
      } catch (err) {
        const formatted = formatGeminiError(err);
        sendSafe({ type: 'error', message: formatted.message });
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      closeLiveSession();
    });

    clientWs.on('error', () => {
      isClosed = true;
      closeLiveSession();
    });
  });

  // Return JSON 404 for unmatched API routes before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir =
      path.basename(__dirname) === 'dist' ? __dirname : path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kinetik server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Kinetik server...`);
    wss.clients.forEach((client) => client.close());
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
