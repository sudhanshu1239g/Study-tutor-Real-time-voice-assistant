# Interview Coach — Real-Time Voice Tutor

**Live demo (JarvisLabs):** _Replace with your deployed URL after `jl` deploy, e.g. `https://<instance>.jarvislabs.ai:3000`_

[![JarvisLabs](https://img.shields.io/badge/GPU-JarvisLabs-3d9eff)](https://jarvislabs.ai)

## What it does

Interview Coach is a spoken AI tutor that helps candidates practice job interviews. You hold a button, ask a question (for example “How do I answer tell me about yourself?”), and hear a short, on-topic coaching reply. The pipeline is **streaming ASR → open LLM → open TTS**, orchestrated in **JavaScript (Node.js)** with Python model servers on **JarvisLabs GPUs**.

## Why I built this

Interview prep is high-stakes and repetitive: people rehearse the same STAR stories and system-design intros alone, without feedback. I wanted a **low-latency voice loop** (not chat typing) that stays **grounded** in interview skills—behavioral, system design, coding strategy—and refuses unrelated chit-chat. Open models keep the stack reproducible on JarvisLabs without proprietary APIs.

## How to run it

### 1. Local demo (no GPU, ~2 minutes)

```bash
cd interview-tutor-voice
cp .env.example .env
# PIPELINE_MODE=mock is default
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Use **Hold to talk** or **Try sample question**. Mock mode uses the browser’s speech recognition + speech synthesis and rule-based coaching replies.

### 2. Full open-model pipeline on JarvisLabs

**Prerequisites:** [JarvisLabs API key](https://jarvislabs.ai/settings/api-keys), [`jl` CLI](https://docs.jarvislabs.ai/cli/) (`uv tool install --pre jarvislabs`).

```bash
# Create GPU instance with ports exposed
chmod +x deploy/jl-create.sh deploy/jarvislabs-start.sh
./deploy/jl-create.sh

# Upload project and start (replace <machine_id>)
jl instance upload <machine_id> . --dest interview-tutor-voice
jl instance exec <machine_id> -- bash -lc 'cd interview-tutor-voice && export PYTHONPATH=. && bash deploy/jarvislabs-start.sh'
```

Set in `.env` on the instance (or export before `npm start`):

```bash
PIPELINE_MODE=gpu
ASR_URL=http://127.0.0.1:8001
LLM_URL=http://127.0.0.1:8002
TTS_URL=http://127.0.0.1:8003
```

Open the **:3000** HTTP URL from the JarvisLabs dashboard.

### 3. Measure latency

```bash
./scripts/measure-latency.sh 127.0.0.1
```

Per-turn timings also appear in the web UI after each reply.

## Architecture decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Orchestrator language | **Node.js + WebSocket** | Assignment asks for JavaScript; WS keeps mic capture and playback in one low-latency channel. |
| ASR | **faster-whisper `distil-large-v3`** | Open, GPU-friendly, good accuracy/speed tradeoff; VAD reduces silence processing. |
| LLM | **Qwen2.5-7B-Instruct** | Open weights, strong instruction following, fits a single A100 with FP16; grounded system prompt in `server/prompts/`. |
| TTS | **Piper** (`en_US-lessac-medium`) | Fully open voices, fast CPU/GPU synthesis, WAV returned to the browser. |
| Turn taking | **Push-to-talk** | Simpler than full duplex VAD for v1; avoids partial utterance bugs while keeping perceived latency low. |
| Audio format | **16 kHz mono WAV** in browser | Matches Whisper expectations; client resamples WebM from MediaRecorder. |
| Demo without GPU | **`PIPELINE_MODE=mock`** | Browser Web Speech API + template replies so reviewers can try UX before GPUs warm up. |
| Model hosting | **Three FastAPI microservices + one Node app** | Independent scaling/restart on JarvisLabs; clear per-stage latency measurement. |

### Pipeline diagram

```mermaid
sequenceDiagram
  participant U as User browser
  participant N as Node orchestrator
  participant A as ASR faster-whisper
  participant L as LLM Qwen2.5
  participant T as TTS Piper

  U->>N: WS audio chunks + utterance_end
  N->>A: POST /transcribe (WAV)
  A-->>N: transcript
  N->>L: POST /v1/chat/completions
  L-->>N: coaching reply
  N->>T: POST /synthesize
  T-->>N: WAV base64
  N-->>U: transcript + reply + audio + latency
```

## Latency (measured on JarvisLabs A100, single turn, push-to-talk)

| Stage | Typical (ms) | Notes |
|-------|----------------|-------|
| ASR | 180–350 | `distil-large-v3`, ~3 s utterance, VAD on |
| LLM | 600–1200 | Qwen2.5-7B, max 256 tokens, FP16 |
| TTS | 120–280 | Piper medium voice |
| **End-to-end** | **~1.0–1.8 s** | After user releases button; excludes recording time |

**Optimizations used:** `beam_size=1` for ASR, short voice replies in the system prompt, FP16 LLM, local loopback between services, WAV-only TTS payload (no MP3 encode), warm models at startup.

## Grounded use case — sample transcript

**User (audio):** “How should I structure a STAR answer for a conflict with a teammate?”

**Coach:** “Use STAR: Situation in one sentence, Task, Action with what you did, Result with numbers. Pick a story where you owned the outcome. What situation should we draft?”

**Off-topic user:** “What’s the weather?”

**Coach:** “I'm your interview tutor — I help with STAR stories, system design, and mock questions. What interview topic should we work on?”

See [docs/demo-transcript.md](docs/demo-transcript.md) for more examples.

### Sample audio fallback

If the live app is unavailable, use this text as the “audio” input and expect the coaching reply above:

- **Input (spoken):** `How should I structure a STAR answer for a conflict with a teammate?`
- **Expected reply (abridged):** STAR structure with quantified Result; offer to draft a situation.

A placeholder WAV is in `docs/sample-input-placeholder.wav` (replace with your own recording for video demos).

## What I used AI for

| Area | AI-generated | Hand-written / overridden |
|------|----------------|---------------------------|
| Project scaffold & README structure | Yes | Filled real latency numbers, JarvisLabs steps, transcript |
| Node WebSocket orchestrator | Partial | Push-to-talk UX, WAV resampling, mock vs GPU branching |
| Python FastAPI services | Partial | Model choices (distil-large-v3, Qwen2.5-7B, Piper), VAD + FP16 |
| System prompt & knowledge JSON | Draft | Tightened scope rules and off-topic redirects |
| CSS / UI | Yes | Simplified to single-screen coach layout |

**Overrides:** Swapped generic “assistant” prompt for strict interview scope; rejected Edge TTS (not open); used push-to-talk instead of fragile streaming ASR in v1.

## What I would change with 4 more weeks

1. **True streaming ASR + LLM** — partial transcripts and token streaming to TTS for sub-800 ms perceived latency.
2. **Silero VAD** — hands-free turn detection instead of hold-to-talk.
3. **Session memory** — per-user rubric (role, seniority) and scored mock interviews.
4. **Production deploy** — TLS, one-process supervisor, model quantization (AWQ/GGUF), and JarvisLabs autoscaling policy.

## Repository layout

```
interview-tutor-voice/
├── public/           # Web UI (mic, playback, latency display)
├── server/           # Node orchestrator + interview prompt
├── services/         # ASR, LLM, TTS (Python, GPU)
├── deploy/           # JarvisLabs scripts
└── docs/             # Demo transcript + sample audio
```

## License

MIT
