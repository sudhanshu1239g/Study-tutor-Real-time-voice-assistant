import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from './config.js';
import { runPipeline } from './pipeline/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, '..', 'public');

const app = express();
app.use(express.json({ limit: '12mb' }));
app.use(express.static(publicDir));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    mode: config.pipelineMode,
    services: {
      asr: config.asrUrl,
      llm: config.llmUrl,
      tts: config.ttsUrl,
    },
  });
});

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

wss.on('connection', (ws) => {
  const history = [];
  let audioChunks = [];

  ws.send(JSON.stringify({ type: 'ready', mode: config.pipelineMode }));

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
      return;
    }

    if (msg.type === 'audio_chunk' && msg.data) {
      audioChunks.push(Buffer.from(msg.data, 'base64'));
      return;
    }

    if (msg.type === 'utterance_end') {
      ws.send(JSON.stringify({ type: 'processing' }));
      const audioBuffer = Buffer.concat(audioChunks);
      audioChunks = [];

      try {
        const result = await runPipeline({ audioBuffer, history });
        if (result.error) {
          ws.send(JSON.stringify({ type: 'error', message: result.error, latency: result }));
          return;
        }

        history.push({ role: 'user', content: result.transcript });
        history.push({ role: 'assistant', content: result.reply });

        ws.send(
          JSON.stringify({
            type: 'result',
            transcript: result.transcript,
            reply: result.reply,
            audio: result.audio ? result.audio.toString('base64') : null,
            latency: {
              asr_ms: result.stages.asr_ms,
              llm_ms: result.stages.llm_ms,
              tts_ms: result.stages.tts_ms,
              total_ms: result.total_ms,
            },
          })
        );
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', message: err.message }));
      }
      return;
    }

    if (msg.type === 'text_turn' && msg.text) {
      ws.send(JSON.stringify({ type: 'processing' }));
      const t0 = performance.now();
      try {
        let reply;
        let audio = null;
        const stages = { asr_ms: 0, llm_ms: 0, tts_ms: 0 };

        if (config.pipelineMode === 'mock') {
          const { mockLlm } = await import('./pipeline/mock.js');
          const tLlm = performance.now();
          reply = mockLlm(msg.text);
          stages.llm_ms = Math.round(performance.now() - tLlm);
        } else {
          const gpu = await import('./pipeline/gpu.js');
          const tLlm = performance.now();
          reply = await gpu.generateReply(history, msg.text);
          stages.llm_ms = Math.round(performance.now() - tLlm);
          const tTts = performance.now();
          audio = await gpu.synthesizeSpeech(reply);
          stages.tts_ms = Math.round(performance.now() - tTts);
        }

        history.push({ role: 'user', content: msg.text });
        history.push({ role: 'assistant', content: reply });
        ws.send(
          JSON.stringify({
            type: 'result',
            transcript: msg.text,
            reply,
            audio: audio ? audio.toString('base64') : null,
            latency: {
              ...stages,
              total_ms: Math.round(performance.now() - t0),
            },
          })
        );
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', message: err.message }));
      }
    }
  });
});

httpServer.listen(config.port, config.host, () => {
  console.log(`Interview Tutor listening on http://${config.host}:${config.port}`);
  console.log(`Pipeline mode: ${config.pipelineMode}`);
});
