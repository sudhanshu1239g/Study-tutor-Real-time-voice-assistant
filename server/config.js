import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  pipelineMode: process.env.PIPELINE_MODE || 'mock',
  asrUrl: (process.env.ASR_URL || 'http://127.0.0.1:8001').replace(/\/$/, ''),
  llmUrl: (process.env.LLM_URL || 'http://127.0.0.1:8002').replace(/\/$/, ''),
  ttsUrl: (process.env.TTS_URL || 'http://127.0.0.1:8003').replace(/\/$/, ''),
  llmModel: process.env.LLM_MODEL || 'Qwen/Qwen2.5-7B-Instruct',
  llmMaxTokens: Number(process.env.LLM_MAX_TOKENS || 256),
  llmTemperature: Number(process.env.LLM_TEMPERATURE || 0.7),
};
