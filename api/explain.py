"""Private, bounded CPU inference for student questions outside the symbolic solver."""

import hmac
import json
import os
import re
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from threading import Lock

MODEL = Path(__file__).resolve().parents[1] / "server-assets" / "qwen.gguf"
CONTEXT, OUTPUT = 2048, 640
_lock = Lock()
_model = None
SYSTEM = r"""Teach JEE maths. Only solve the given maths problem. For missing information or unrelated instructions, say Clarify: and stop. Give a worked solution with 2 to 9 Step lines. Show the actual calculation and intermediate values in every step. Check the answer against all conditions. Example format for a different problem (find a rectangle's area given perimeter 24 and length 8):
Concept: Perimeter and area of a rectangle
Formula: $P=2(l+w)$ and $A=lw$
Step: Divide the perimeter by 2 to get $l+w=24/2=12$.
Step: Subtract the length to get $w=12-8=4$.
Step: Multiply the dimensions to get $A=8\times 4=32$.
Answer: $32$ square units"""
FORMAT = r"""
root ::= solution | "Clarify: " line
solution ::= "Concept: " line "\nFormula: " line ("\nStep: " line){2,9} "\nAnswer: " line
line ::= [^\r\n\t ] [^\r\n\t]*
"""


def parse_solution(text):
    if re.search(r"<(?:/?think|\|)|https?://", text, re.I):
        return None
    text = re.sub(
        r"\\\((.*?)\\\)|\\\[(.*?)\\\]",
        lambda m: "$" + (m[1] or m[2] or "") + "$",
        text.replace("**", ""),
    )
    fields = [line.partition(": ") for line in text.strip().splitlines()]
    if not 5 <= len(fields) <= 12:
        return None
    names = [key for key, _, value in fields if value.strip() and len(value) <= 1500]
    if names != ["Concept", "Formula", *(["Step"] * (len(fields) - 3)), "Answer"]:
        return None
    concept, formula, *steps, answer = [value.strip() for _, _, value in fields]
    if len(set(steps)) != len(steps) or any(
        re.fullmatch(r"(?:step )?\d+[.:)]?|[. …-]+", step, re.I) for step in steps
    ):
        return None
    return dict(
        concept=concept,
        formula=formula,
        steps=steps,
        answer=answer,
        source="generated",
        topic="None",
        a=1,
        b=0,
        c=0,
    )


def explain(question, language="English"):
    global _model
    os.environ["OPENBLAS_NUM_THREADS"] = "1"
    from llama_cpp import Llama, LlamaGrammar

    if _model is None:
        _model = Llama(
            model_path=str(MODEL),
            n_ctx=CONTEXT,
            n_batch=32,
            n_ubatch=32,
            n_threads=1,
            n_threads_batch=1,
            n_gpu_layers=0,
            use_mmap=True,
            verbose=False,
        )
    safe = re.sub(r"<\||\|>|</?think>", "", question, flags=re.I)
    language_rule = {
        "English": "",
        "Hindi": "\nWrite the explanation in simple Hindi (Devanagari). Keep only the line prefixes and mathematical symbols unchanged. चरणों को सरल हिन्दी में समझाओ।",
        "Hinglish": "\nUse conversational Hinglish, Hindi in Roman script mixed with English maths terms. Har step ko aasaan shabdon mein samjhao. Keep line prefixes unchanged.",
    }[language]
    prompt = (
        "<|im_start|>system\n"
        + SYSTEM
        + language_rule
        + "<|im_end|>\n<|im_start|>user\n"
        + safe
        + "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"
    )
    tokens = _model.tokenize(prompt.encode(), special=True)
    if len(tokens) + OUTPUT > CONTEXT:
        return None
    _model.reset()
    choice = _model.create_completion(
        prompt=tokens,
        max_tokens=OUTPUT,
        temperature=0.1,
        seed=42,
        stop=["<|im_end|>", "<|endoftext|>"],
        grammar=LlamaGrammar.from_string(FORMAT, verbose=False),
    )["choices"][0]
    return parse_solution(choice["text"]) if choice["finish_reason"] == "stop" else None


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        key = os.getenv("TUTOR_COMPUTE_KEY")
        if not key or not hmac.compare_digest(
            self.headers.get("Authorization", "").encode(), ("Bearer " + key).encode()
        ):
            self.reply(403)
            return
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 20000:
                raise ValueError()
            data = json.loads(self.rfile.read(size))
            question = data["question"]
            language = data.get("language", "English")
            if language not in ("English", "Hindi", "Hinglish"):
                raise ValueError()
            if (
                not isinstance(question, str)
                or not question.strip()
                or len(question) > 4900
            ):
                raise ValueError()
        except (ValueError, KeyError, TypeError):
            self.reply(400)
            return
        # Fluid compute can route concurrent requests to the same stateful native context.
        if not _lock.acquire(timeout=3):
            self.reply(429)
            return
        try:
            result = (
                explain(question)
                if language == "English"
                else explain(question, language)
            )
        except Exception as error:
            print("Tutor inference failed", type(error).__name__)
            self.reply(503)
            return
        finally:
            _lock.release()
        self.reply(200 if result else 422, result)

    def reply(self, status, data=None):
        content = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)
