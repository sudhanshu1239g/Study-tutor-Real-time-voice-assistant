"""
Open-source TTS via Piper.
Deploy: uvicorn services.tts.main:app --host 0.0.0.0 --port 8003
"""
import base64
import io
import os
import time
import urllib.request
import wave
from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel

VOICE_URL = os.getenv(
    "PIPER_VOICE_URL",
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx",
)
VOICE_JSON_URL = VOICE_URL + ".json"
MODELS_DIR = Path(os.getenv("PIPER_MODELS_DIR", "/tmp/piper-models"))

app = FastAPI(title="Interview Coach TTS")
voice = None


class SynthRequest(BaseModel):
    text: str


def _download(url: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        urllib.request.urlretrieve(url, dest)


@app.on_event("startup")
def load_voice():
    global voice
    from piper import PiperVoice

    onnx_path = MODELS_DIR / "en_US-lessac-medium.onnx"
    json_path = MODELS_DIR / "en_US-lessac-medium.onnx.json"
    _download(VOICE_URL, onnx_path)
    _download(VOICE_JSON_URL, json_path)
    voice = PiperVoice.load(str(onnx_path), config_path=str(json_path))


@app.get("/health")
def health():
    return {"ok": True, "engine": "piper"}


@app.post("/synthesize")
def synthesize(req: SynthRequest):
    t0 = time.perf_counter()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(voice.config.sample_rate)
        voice.synthesize(req.text[:500], wav_file)
    audio_b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    ms = int((time.perf_counter() - t0) * 1000)
    return {"audio_base64": audio_b64, "latency_ms": ms, "format": "wav"}
