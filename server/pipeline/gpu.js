import { config } from '../config.js';
import { buildMessages } from '../prompts/interview-tutor.js';

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${url} failed (${res.status}): ${err}`);
  }
  return res.json();
}

export async function transcribeAudio(wavBuffer) {
  const res = await fetch(`${config.asrUrl}/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body: wavBuffer,
  });
  if (!res.ok) throw new Error(`ASR failed: ${await res.text()}`);
  const data = await res.json();
  return data.text?.trim() || '';
}

export async function generateReply(history, userText) {
  const messages = buildMessages(history, userText);
  const data = await postJson(`${config.llmUrl}/v1/chat/completions`, {
    model: config.llmModel,
    messages,
    max_tokens: config.llmMaxTokens,
    temperature: config.llmTemperature,
    stream: false,
  });
  return data.choices?.[0]?.message?.content?.trim() || '';
}

export async function synthesizeSpeech(text) {
  const data = await postJson(`${config.ttsUrl}/synthesize`, { text });
  if (!data.audio_base64) throw new Error('TTS returned no audio');
  return Buffer.from(data.audio_base64, 'base64');
}
