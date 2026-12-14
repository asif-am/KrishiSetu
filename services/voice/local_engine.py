#!/usr/bin/env python3
"""
Offline Voice Engine for Farm AI
Provides local Whisper-base/tiny STT and Piper/Edge neural TTS on port 4110.
"""

import asyncio
import base64
import io
import json
import os
import re
import sys
import tempfile
import time
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer

os.environ["PYTHONIOENCODING"] = "utf-8"
os.environ["PYTHONUTF8"] = "1"
if sys.platform == "win32":
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except Exception:
            pass

PORT = int(os.environ.get("LOCAL_VOICE_PORT", 4110))
EDGE_TTS_TIMEOUT_SEC = float(os.environ.get("EDGE_TTS_TIMEOUT_SEC", "6.0"))
MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")

PIPER_MODELS = {
    "hi": ("hi_IN-priyamvada-medium", "Hindi"),
    "en": ("en_US-lessac-high", "English"),
}

HINDI_UNIT_REPLACEMENTS = [
    (r"\bkg/ha\b", "किलोग्राम प्रति हेक्टेयर"),
    (r"\bkg\b", "किलो"),
    (r"\bha\b", "हेक्टेयर"),
    (r"\bpH\b", "पी एच"),
    (r"\bCRI\b", "सी आर आई"),
    (r"\bN:P:K\b", "एन पी के"),
    (r"\bNPK\b", "एन पी के"),
    (r"\bDAP\b", "डी ए पी"),
    (r"\bMOP\b", "एम ओ पी"),
    (r"\(yellow rust\)", "पीला रतुआ"),
    (r"\(brown rust\)", "भूरा रतुआ"),
    (r"\(black rust\)", "काला रतुआ"),
    (r"\(karnal bunt\)", "करनाल बंट"),
]

HINDI_NUMBERS = {
    "0": "शून्य", "1": "एक", "2": "दो", "3": "तीन", "4": "चार", "5": "पांच",
    "6": "छह", "7": "सात", "8": "आठ", "9": "नौ", "10": "दस",
    "11": "ग्यारह", "12": "बारह", "13": "तेरह", "14": "चौदह", "15": "पंद्रह",
    "16": "सोलह", "17": "सत्रह", "18": "अठारह", "19": "उन्नीस", "20": "बीस",
    "21": "इक्कीस", "25": "पच्चीस", "30": "तीस", "40": "चालीस", "50": "पचास",
    "60": "साठ", "70": "सत्तर", "75": "पचहत्तर", "80": "अस्सी", "90": "नब्बे",
    "100": "सौ", "120": "एक सौ बीस", "150": "एक सौ पचास",
}

HINDI_ORDINALS = {
    "1": "पहला", "2": "दूसरा", "3": "तीसरा", "4": "चौथा", "5": "पांचवां",
    "6": "छठा", "7": "सातवां", "8": "आठवां", "9": "नौवां", "10": "दसवां",
}
ENGLISH_ORDINALS = {
    "1": "First", "2": "Second", "3": "Third", "4": "Fourth", "5": "Fifth",
    "6": "Sixth", "7": "Seventh", "8": "Eighth", "9": "Ninth", "10": "Tenth",
}
HINDI_KEYWORDS = {
    "kya", "kaise", "kab", "kaha", "kitna", "gehu", "dhan", "fasal",
    "sinchai", "khad", "urea", "mitti", "dawai", "rog", "kisan", "namaste",
}
INDIC_LANGS = {"hi", "ur", "mr", "gu", "pa", "bn"}
BILINGUAL_PROMPT = "नमस्ते किसान भाई। गेहूं की फसल, धान, सिंचाई, खाद, यूरिया, रोग, कीटनाशक। Agriculture farming advice in Hindi and English."

print("=" * 60, flush=True)
print("Initializing Farm AI Local Offline Voice Engine (Whisper + Piper)", flush=True)
print("=" * 60, flush=True)

piper_voices = {}
try:
    from piper.voice import PiperVoice
    for lang_key, (stem, label) in PIPER_MODELS.items():
        model_path = os.path.join(MODELS_DIR, f"{stem}.onnx")
        config_path = f"{model_path}.json"
        if os.path.exists(model_path) and os.path.exists(config_path):
            try:
                piper_voices[lang_key] = PiperVoice.load(model_path, config_path=config_path)
                print(f"  [OK] Loaded {label} neural voice: {stem}.onnx", flush=True)
            except Exception as e:
                print(f"  [WARN] Failed to load {label} Piper model: {e}", flush=True)
except ImportError:
    print("  [WARN] piper-tts module not found; local Piper TTS disabled", flush=True)

whisper_model = None
try:
    from faster_whisper import WhisperModel
    for size in ("base", "tiny"):
        try:
            whisper_model = WhisperModel(size, device="cpu", compute_type="int8")
            print(f"  [OK] Whisper {size.title()} STT model loaded", flush=True)
            break
        except Exception as e:
            print(f"  [WARN] Failed to load Whisper {size}: {e}", flush=True)
except ImportError:
    print("  [WARN] faster_whisper module not found; local Whisper STT disabled", flush=True)

try:
    import edge_tts
    HAS_EDGE_TTS = True
    print("  [OK] Edge Neural TTS loaded (SwaraNeural & NeerjaExpressive)", flush=True)
except ImportError:
    HAS_EDGE_TTS = False
    print("  [WARN] edge_tts module not found, will rely on Piper", flush=True)


def _format_speech_lines(text: str, ordinals: dict, point_label: str, punct: str, end_chars: str) -> str:
    text = re.sub(
        r"^\s*(\d+)[\.\)]\s+",
        lambda m: f"{punct} {ordinals.get(m.group(1), f'{point_label} {m.group(1)}')}: ",
        text,
        flags=re.MULTILINE,
    )
    text = re.sub(r"^\s*[-•*]\s+", f"{punct} ", text, flags=re.MULTILINE)
    lines = [
        line + (punct if line[-1] not in end_chars else "")
        for raw in text.split("\n")
        if (line := raw.strip())
    ]
    joined = " ".join(lines)
    if punct == "।":
        joined = re.sub(r"[:|]", "। ", joined)
    joined = re.sub(rf"{re.escape(punct)}{{2,}}", punct, joined)
    return re.sub(r"\s+", " ", joined).strip().lstrip(f"{punct} ")


def normalize_hindi_text(text: str) -> str:
    """Preprocesses Hindi text for stutter-free neural speech synthesis."""
    for pattern, rep in HINDI_UNIT_REPLACEMENTS:
        text = re.sub(pattern, rep, text, flags=re.IGNORECASE)
    text = re.sub(
        r"(\d+)\s*-\s*(\d+)",
        lambda m: f"{HINDI_NUMBERS.get(m.group(1), m.group(1))} से {HINDI_NUMBERS.get(m.group(2), m.group(2))}",
        text,
    )
    for num, word in sorted(HINDI_NUMBERS.items(), key=lambda x: -len(x[0])):
        text = re.sub(rf"\b{num}\b", word, text)
    text = re.sub(r"\([a-zA-Z\s]+\)", "", text)
    text = re.sub(r"[*#_`~]", "", text)
    return _format_speech_lines(text, HINDI_ORDINALS, "बिंदु", "।", ".!?।:")


def normalize_english_text(text: str) -> str:
    """Preprocesses English text for natural cadence across bullet points."""
    text = re.sub(r"```[\s\S]*?```", "", text)
    text = re.sub(r"[*#_`~>]", "", text)
    return _format_speech_lines(text, ENGLISH_ORDINALS, "Point", ".", ".!?:")


def _clean_for_language(text: str, lang_key: str) -> str:
    return normalize_hindi_text(text) if lang_key == "hi" else normalize_english_text(text)


async def _edge_synth_async(text: str, voice_name: str) -> bytes:
    async def _stream() -> bytes:
        buf = bytearray()
        async for chunk in edge_tts.Communicate(text, voice_name, rate="+10%").stream():
            if chunk["type"] == "audio":
                buf.extend(chunk["data"])
        return bytes(buf)

    return await asyncio.wait_for(_stream(), timeout=EDGE_TTS_TIMEOUT_SEC)


def synthesize_edge_tts(text: str, language: str = "hi") -> tuple[bytes, str, str]:
    if not HAS_EDGE_TTS:
        raise RuntimeError("edge_tts not available")
    lang_key = "hi" if language.startswith("hi") else "en"
    voice_name = "hi-IN-SwaraNeural" if lang_key == "hi" else "en-IN-NeerjaExpressiveNeural"
    audio_bytes = asyncio.run(_edge_synth_async(_clean_for_language(text, lang_key), voice_name))
    return audio_bytes, "audio/mpeg", voice_name


def synthesize_speech(text: str, language: str = "hi", mode: str = "offline") -> tuple[bytes, str, str, str]:
    """Synthesize speech using Edge Neural TTS when online, falling back to local Piper."""
    if mode == "online" and HAS_EDGE_TTS:
        try:
            audio_bytes, mime_type, voice_name = synthesize_edge_tts(text, language)
            return audio_bytes, mime_type, "edge-neural", voice_name
        except Exception as edge_err:
            print(f"[TTS] Edge Neural TTS failed, falling back to Piper: {edge_err}", flush=True)

    lang_key = "hi" if language.startswith("hi") else "en"
    voice = piper_voices.get(lang_key) or piper_voices.get("en")
    if not voice:
        raise RuntimeError(f"No Piper voice model loaded for language: {language}")

    clean_text = _clean_for_language(text, lang_key)
    voice_name = PIPER_MODELS[lang_key][0]
    try:
        import piper.config
        syn_cfg = piper.config.SynthesisConfig(length_scale=0.92, noise_scale=0.667, noise_w_scale=0.8)
    except Exception:
        syn_cfg = None

    wav_io = io.BytesIO()
    with wave.open(wav_io, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(voice.config.sample_rate)
        kwargs = {"syn_config": syn_cfg} if syn_cfg else {}
        for chunk in voice.synthesize(clean_text, **kwargs):
            wav_file.writeframes(chunk.audio_int16_bytes)

    return wav_io.getvalue(), "audio/wav", "piper", voice_name


def _run_whisper(file_path: str, language: str | None) -> tuple[str, object]:
    segments, info = whisper_model.transcribe(
        file_path,
        language=language,
        beam_size=5,
        temperature=0.0,
        initial_prompt=BILINGUAL_PROMPT,
        vad_filter=False,
    )
    return " ".join(s.text.strip() for s in segments).strip(), info


def transcribe_audio(audio_bytes: bytes, language: str = "auto") -> tuple[str, str, float]:
    """Transcribe audio bytes using Whisper with multilingual Indic language identification."""
    if not whisper_model:
        raise RuntimeError("Whisper model is not loaded")

    ext = ".webm" if audio_bytes.startswith(b"\x1a\x45\xdf\xa3") else ".ogg" if audio_bytes.startswith(b"OggS") else ".wav"
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
        tf.write(audio_bytes)
        tf_path = tf.name

    try:
        lang_code = "hi" if (language and language.startswith("hi")) else None
        transcript, info = _run_whisper(tf_path, lang_code)
        all_probs = getattr(info, "all_language_probs", []) or []
        indic_prob = sum(p for lang, p in all_probs if lang in INDIC_LANGS)

        if not re.search(r"[\u0900-\u097F]", transcript) and indic_prob >= 0.18 and lang_code is None:
            try:
                retry_text, retry_info = _run_whisper(tf_path, "hi")
                if re.search(r"[\u0900-\u097F]", retry_text):
                    transcript, info = retry_text, retry_info
            except Exception as retry_err:
                sys.stderr.write(f"[LocalVoice] Retry with language='hi' failed: {retry_err}\n")

        if re.search(r"[\u0900-\u097F]", transcript):
            return transcript, "hi", 0.99
        if (info and getattr(info, "language", "") in INDIC_LANGS) or indic_prob >= 0.20:
            return transcript, "hi", max(float(getattr(info, "language_probability", 0.90)), float(indic_prob))

        words = set(re.findall(r"\b[a-z]+\b", transcript.lower()))
        if words & HINDI_KEYWORDS:
            return transcript, "hi", 0.92
        if info and getattr(info, "language", ""):
            return transcript, info.language, float(getattr(info, "language_probability", 0.85))
        return transcript, "en", 0.85
    finally:
        if os.path.exists(tf_path):
            try:
                os.remove(tf_path)
            except Exception:
                pass


class VoiceRequestHandler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_bytes(self, status: int, content_type: str, payload: bytes, extra_headers: dict[str, str] | None = None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self._send_cors()
        self.end_headers()
        self.wfile.write(payload)

    def _send_json(self, status: int, data: dict):
        self._send_bytes(status, "application/json", json.dumps(data).encode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        if self.path in ("/health", "/"):
            self._send_json(200, {
                "status": "ok",
                "service": "local-voice-engine",
                "whisper": whisper_model is not None,
                "piper": list(piper_voices.keys()),
            })
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))

        if self.path == "/tts":
            try:
                data = json.loads(body.decode("utf-8"))
                text = data.get("text", "")
                if not text:
                    self._send_json(400, {"error": "Missing text"})
                    return
                t0 = time.time()
                audio_bytes, mime_type, provider, voice_name = synthesize_speech(
                    text, data.get("language", "hi"), data.get("mode", "online")
                )
                self._send_bytes(200, mime_type, audio_bytes, {
                    "X-TTS-Provider": provider,
                    "X-TTS-Voice": voice_name,
                    "X-Generation-Time-Ms": str(round((time.time() - t0) * 1000)),
                })
            except Exception as err:
                self._send_json(500, {"error": str(err)})
            return

        if self.path == "/stt":
            try:
                data = json.loads(body.decode("utf-8"))
                audio_b64 = data.get("audio", "") or data.get("audioBase64", "")
                if not audio_b64:
                    self._send_json(400, {"error": "Missing audio data"})
                    return
                t0 = time.time()
                transcript, detected_lang, confidence = transcribe_audio(
                    base64.b64decode(audio_b64), data.get("language", "auto")
                )
                self._send_json(200, {
                    "text": transcript,
                    "language": detected_lang,
                    "confidence": confidence,
                    "provider": "whisper-base",
                    "timeMs": round((time.time() - t0) * 1000),
                })
            except Exception as err:
                self._send_json(500, {"error": str(err)})
            return

        self.send_response(404)
        self.end_headers()

    def log_message(self, format, *args):
        sys.stderr.write(f"[LocalVoice] {args[0]} {args[1]}\n")


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", PORT), VoiceRequestHandler)
    print(f"Farm AI Offline Voice Engine running on http://127.0.0.1:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Local Voice Engine", flush=True)
        server.server_close()
