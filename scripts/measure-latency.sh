#!/usr/bin/env bash
# Measure per-stage latency against running GPU services (health + sample TTS).
set -euo pipefail

BASE="${1:-http://127.0.0.1}"
echo "ASR health:"
curl -sf "${BASE}:8001/health" | head -c 200
echo ""
echo "LLM health:"
curl -sf "${BASE}:8002/health" | head -c 200
echo ""
echo "TTS sample:"
curl -sf -X POST "${BASE}:8003/synthesize" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Practice your STAR story in under two minutes."}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('latency_ms', d.get('latency_ms'), 'bytes', len(d.get('audio_base64','')))"
