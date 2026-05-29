"""
OpenAI-compatible chat API for Qwen2.5 (open LLM).
Deploy: uvicorn services.llm.main:app --host 0.0.0.0 --port 8002
"""
import os
import time
from typing import List, Literal, Optional

import torch
from fastapi import FastAPI
from pydantic import BaseModel
from transformers import AutoModelForCausalLM, AutoTokenizer, pipeline

MODEL_ID = os.getenv("LLM_MODEL", "Qwen/Qwen2.5-7B-Instruct")

app = FastAPI(title="Interview Coach LLM")
chat_pipe = None


class Message(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    model: str
    messages: List[Message]
    max_tokens: int = 256
    temperature: float = 0.7
    stream: bool = False


@app.on_event("startup")
def load_model():
    global chat_pipe
    tok = AutoTokenizer.from_pretrained(MODEL_ID, trust_remote_code=True)
    model = AutoModelForCausalLM.from_pretrained(
        MODEL_ID,
        torch_dtype=torch.float16,
        device_map="auto",
        trust_remote_code=True,
    )
    chat_pipe = pipeline(
        "text-generation",
        model=model,
        tokenizer=tok,
        device_map="auto",
    )


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_ID}


@app.post("/v1/chat/completions")
def chat(req: ChatRequest):
    t0 = time.perf_counter()
    prompt = chat_pipe.tokenizer.apply_chat_template(
        [m.model_dump() for m in req.messages],
        tokenize=False,
        add_generation_prompt=True,
    )
    out = chat_pipe(
        prompt,
        max_new_tokens=req.max_tokens,
        do_sample=req.temperature > 0,
        temperature=req.temperature,
        return_full_text=False,
    )[0]["generated_text"]
    ms = int((time.perf_counter() - t0) * 1000)
    return {
        "choices": [{"message": {"role": "assistant", "content": out.strip()}}],
        "latency_ms": ms,
        "model": MODEL_ID,
    }
