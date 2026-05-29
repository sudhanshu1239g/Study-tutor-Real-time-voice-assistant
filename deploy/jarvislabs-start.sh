#!/usr/bin/env bash
# Run on a JarvisLabs GPU instance (A100 / RTX 4090 recommended).
# Expose ports 3000, 8001-8003 via: jl instance create --gpu A100 --http-ports 3000,8001,8002,8003

set -euo pipefail
cd "$(dirname "$0")/.."

python3 -m venv .venv
source .venv/bin/activate
pip install -q -r services/requirements.txt
npm ci

export PIPELINE_MODE=gpu
export ASR_URL=http://127.0.0.1:8001
export LLM_URL=http://127.0.0.1:8002
export TTS_URL=http://127.0.0.1:8003
export ASR_DEVICE=cuda
export ASR_COMPUTE=float16
export LLM_MODEL=Qwen/Qwen2.5-7B-Instruct

export PYTHONPATH=.

echo "Starting ASR (faster-whisper distil-large-v3)..."
uvicorn services.asr.main:app --host 0.0.0.0 --port 8001 &
ASR_PID=$!

echo "Starting LLM (Qwen2.5-7B-Instruct)..."
uvicorn services.llm.main:app --host 0.0.0.0 --port 8002 &
LLM_PID=$!

echo "Starting TTS (Piper)..."
uvicorn services.tts.main:app --host 0.0.0.0 --port 8003 &
TTS_PID=$!

echo "Waiting for model services..."
for port in 8001 8002 8003; do
  for i in $(seq 1 120); do
    if curl -sf "http://127.0.0.1:${port}/health" >/dev/null 2>&1; then
      echo "Port ${port} ready"
      break
    fi
    sleep 5
  done
done

echo "Starting Node orchestrator on :3000..."
npm start &
NODE_PID=$!

wait $NODE_PID
