import { config } from '../config.js';
import * as gpu from './gpu.js';
import * as mock from './mock.js';

function now() {
  return performance.now();
}

export async function runPipeline({ audioBuffer, history }) {
  const stages = { asr_ms: 0, llm_ms: 0, tts_ms: 0 };
  const t0 = now();

  let transcript;
  const tAsr = now();
  if (config.pipelineMode === 'mock') {
    transcript = mock.mockTranscribe();
  } else if (!audioBuffer?.length) {
    return {
      error: 'No audio received. Hold the button longer while speaking.',
      stages,
      total_ms: Math.round(now() - t0),
    };
  } else {
    transcript = await gpu.transcribeAudio(audioBuffer);
  }
  stages.asr_ms = Math.round(now() - tAsr);

  if (!transcript) {
    return {
      error: 'No speech detected. Hold the mic button and speak clearly.',
      stages,
      total_ms: Math.round(now() - t0),
    };
  }

  const tLlm = now();
  let reply;
  if (config.pipelineMode === 'mock') {
    reply = mock.mockLlm(transcript);
  } else {
    reply = await gpu.generateReply(history, transcript);
  }
  stages.llm_ms = Math.round(now() - tLlm);

  const tTts = now();
  let audioOut = null;
  if (config.pipelineMode === 'mock') {
    audioOut = mock.mockTtsBytes();
  } else {
    audioOut = await gpu.synthesizeSpeech(reply);
  }
  stages.tts_ms = Math.round(now() - tTts);

  const total_ms = Math.round(now() - t0);
  return {
    transcript,
    reply,
    audio: audioOut,
    stages,
    total_ms,
  };
}
