#!/usr/bin/env bash
# Create JarvisLabs instance with HTTP ports for the web app + model APIs.
# Requires: uv tool install --pre jarvislabs  &&  export JARVISLABS_API_KEY=...

set -euo pipefail

GPU="${GPU:-A100}"
NAME="${NAME:-interview-coach}"

jl instance create \
  --gpu "$GPU" \
  --name "$NAME" \
  --http-ports 3000,8001,8002,8003 \
  --storage 80 \
  --yes

echo ""
echo "Next steps:"
echo "  1. jl instance list   # copy machine id"
echo "  2. jl instance upload <id> . --dest interview-tutor-voice"
echo "  3. jl instance exec <id> -- bash interview-tutor-voice/deploy/jarvislabs-start.sh"
echo "  4. Open the :3000 URL from the JarvisLabs dashboard"
