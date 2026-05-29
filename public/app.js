const userTextEl = document.getElementById('user-text');
const coachTextEl = document.getElementById('coach-text');
const talkBtn = document.getElementById('talk-btn');
const sampleBtn = document.getElementById('sample-btn');
const pulse = document.getElementById('pulse');
const modeBadge = document.getElementById('mode-badge');
const latencyEl = document.getElementById('latency');
const hintEl = document.getElementById('hint');

let ws;
let pipelineMode = 'mock';
let mediaRecorder;
let audioChunks = [];
let recognition;

function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

function connect() {
  ws = new WebSocket(wsUrl());
  ws.onopen = () => {
    talkBtn.disabled = false;
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'ready') {
      pipelineMode = msg.mode;
      modeBadge.textContent = msg.mode === 'gpu' ? 'GPU pipeline' : 'Demo (mock)';
      hintEl.textContent =
        msg.mode === 'gpu'
          ? 'Streaming ASR → Qwen LLM → Piper TTS on JarvisLabs.'
          : 'Demo mode: browser speech + rule-based coach. Deploy with PIPELINE_MODE=gpu for full pipeline.';
    }
    if (msg.type === 'processing') {
      pulse.className = 'pulse processing';
      talkBtn.disabled = true;
    }
    if (msg.type === 'result') {
      pulse.className = 'pulse idle';
      talkBtn.disabled = false;
      userTextEl.textContent = msg.transcript;
      coachTextEl.textContent = msg.reply;
      if (msg.latency) {
        latencyEl.hidden = false;
        document.getElementById('lat-asr').textContent = msg.latency.asr_ms;
        document.getElementById('lat-llm').textContent = msg.latency.llm_ms;
        document.getElementById('lat-tts').textContent = msg.latency.tts_ms;
        document.getElementById('lat-total').textContent = msg.latency.total_ms;
      }
      if (msg.audio) {
        playWavBase64(msg.audio);
      } else if (pipelineMode === 'mock') {
        speak(msg.reply);
      }
    }
    if (msg.type === 'error') {
      pulse.className = 'pulse idle';
      talkBtn.disabled = false;
      coachTextEl.textContent = msg.message;
    }
  };
  ws.onclose = () => {
    modeBadge.textContent = 'Reconnecting…';
    setTimeout(connect, 1500);
  };
}

function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.02;
  window.speechSynthesis.speak(u);
}

function playWavBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.onended = () => URL.revokeObjectURL(url);
  audio.play();
}

async function startRecording() {
  audioChunks = [];
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  mediaRecorder = new MediaRecorder(stream, { mimeType: getMimeType() });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) audioChunks.push(e.data);
  };
  mediaRecorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    if (pipelineMode === 'mock') {
      await handleMockFromMic();
      return;
    }
    const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType });
    const wav = await blobToWav(blob);
    const b64 = arrayBufferToBase64(await wav.arrayBuffer());
    ws.send(JSON.stringify({ type: 'audio_chunk', data: b64 }));
    ws.send(JSON.stringify({ type: 'utterance_end' }));
  };
  mediaRecorder.start(250);
  pulse.className = 'pulse listening';
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

function getMimeType() {
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
    return 'audio/webm;codecs=opus';
  }
  return 'audio/webm';
}

async function blobToWav(blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  const arrayBuf = await blob.arrayBuffer();
  const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
  const mono = audioBuf.numberOfChannels > 1 ? mixDown(audioBuf) : audioBuf.getChannelData(0);
  const resampled = resample(mono, audioBuf.sampleRate, 16000);
  return encodeWav(resampled, 16000);
}

function mixDown(buf) {
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const out = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) out[i] = (L[i] + R[i]) / 2;
  return out;
}

function resample(input, fromRate, toRate) {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const len = Math.round(input.length / ratio);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const idx = i * ratio;
    const i0 = Math.floor(idx);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = idx - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

function encodeWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function handleMockFromMic() {
  const text = await recognizeOnce();
  userTextEl.textContent = text || '(no speech)';
  if (!text) {
    coachTextEl.textContent = 'I did not catch that. Try again or use the sample question.';
    pulse.className = 'pulse idle';
    return;
  }
  ws.send(JSON.stringify({ type: 'text_turn', text }));
}

function recognizeOnce() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    return Promise.resolve('Tell me how to answer tell me about yourself.');
  }
  return new Promise((resolve) => {
    recognition = new SR();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (e) => resolve(e.results[0][0].transcript);
    recognition.onerror = () => resolve('');
    recognition.onend = () => {};
    recognition.start();
    setTimeout(() => {
      try {
        recognition.stop();
      } catch {
        /* ignore */
      }
    }, 4000);
  });
}

function sendSample() {
  const sample = 'How should I structure a STAR answer for a conflict with a teammate?';
  userTextEl.textContent = sample;
  ws.send(JSON.stringify({ type: 'text_turn', text: sample }));
  pulse.className = 'pulse processing';
}

talkBtn.addEventListener('mousedown', () => startRecording().catch(() => {
  coachTextEl.textContent = 'Microphone access denied. Allow mic permission and refresh.';
}));
talkBtn.addEventListener('mouseup', stopRecording);
talkBtn.addEventListener('mouseleave', () => {
  if (mediaRecorder?.state === 'recording') stopRecording();
});
talkBtn.addEventListener('touchstart', (e) => {
  e.preventDefault();
  startRecording();
});
talkBtn.addEventListener('touchend', (e) => {
  e.preventDefault();
  stopRecording();
});

sampleBtn.addEventListener('click', sendSample);

connect();
