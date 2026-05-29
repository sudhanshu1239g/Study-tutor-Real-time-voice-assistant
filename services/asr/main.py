"""
Streaming-capable ASR service using faster-whisper (open-source).
Deploy on JarvisLabs GPU: uvicorn services.asr.main:app --host 0.0.0.0 --port 8001
"""
import io
import os
import time

import numpy as np
from fastapi import FastAPI, Request, Response
from faster_whisper import WhisperModel

MODEL_SIZE = os.getenv("ASR_MODEL", "distil-large-v3")
DEVICE = os.getenv("ASR_DEVICE", "cuda")
COMPUTE = os.getenv("ASR_COMPUTE", "float16")

app = FastAPI(title="Interview Coach ASR")
model = None


@app.on_event("startup")
def load_model():
    global model
    model = WhisperModel(MODEL_SIZE, device=DEVICE, compute_type=COMPUTE)


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_SIZE}


@app.post("/transcribe")
async def transcribe(request: Request):
    """Accept raw 16 kHz mono WAV bytes."""
    t0 = time.perf_counter()
    audio_bytes = await request.body()
    if not audio_bytes:
        return {"text": "", "latency_ms": 0}

    import wave

    with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
        sr = wf.getframerate()
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0

    if sr != 16000:
        # simple decimation if client sent wrong rate
        ratio = sr / 16000
        idx = (np.arange(int(len(pcm) / ratio)) * ratio).astype(int)
        pcm = pcm[np.clip(idx, 0, len(pcm) - 1)]

    segments, _info = model.transcribe(
        pcm,
        language="en",
        vad_filter=True,
        beam_size=1,
        best_of=1,
    )
    text = " ".join(s.text.strip() for s in segments).strip()
    ms = int((time.perf_counter() - t0) * 1000)
    return {"text": text, "latency_ms": ms}


@app.get("/")
def root():
    return Response(content="ASR ok", media_type="text/plain")
