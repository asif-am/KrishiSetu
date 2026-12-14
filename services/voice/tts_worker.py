#!/usr/bin/env python3
"""
Dedicated High-Fidelity TTS Worker for Farm AI
- Online: Microsoft Edge Neural TTS (SwaraNeural for Hindi, NeerjaNeural for English)
- Offline: Local Piper Neural TTS (Priyamvada for Hindi, Lessac-High for English)
"""

import asyncio
import base64
import importlib.util
import io
import json
import os
import re
import sys
import wave

EDGE_TTS_TIMEOUT_SEC = float(os.environ.get("EDGE_TTS_TIMEOUT_SEC", "6.0"))

if sys.platform == "win32":
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except Exception:
            pass

MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
PIPER_MODELS = {
    "hi": "hi_IN-priyamvada-medium",
    "en": "en_US-lessac-high",
}
ORDINALS = {
    "hi": (
        {"1": "पहला", "2": "दूसरा", "3": "तीसरा", "4": "चौथा", "5": "पांचवां",
         "6": "छठा", "7": "सातवां", "8": "आठवां", "9": "नौवां", "10": "दसवां"},
        "बिंदु",
        "।",
        ".!?।:",
    ),
    "en": (
        {"1": "First", "2": "Second", "3": "Third", "4": "Fourth", "5": "Fifth",
         "6": "Sixth", "7": "Seventh", "8": "Eighth", "9": "Ninth", "10": "Tenth"},
        "Point",
        ".",
        ".!?:",
    ),
}
piper_voices = {}


def check_capabilities() -> dict:
    return {
        "python": sys.executable,
        "edge_tts": importlib.util.find_spec("edge_tts") is not None,
        "piper": importlib.util.find_spec("piper") is not None,
    }


def get_piper_voice(lang_key: str):
    if lang_key in piper_voices:
        return piper_voices[lang_key], None
    if importlib.util.find_spec("piper") is None:
        return None, f"Python package 'piper-tts' (piper.voice) is not installed in {sys.executable}"

    try:
        from piper.voice import PiperVoice

        stem = PIPER_MODELS[lang_key]
        model_path = os.path.join(MODELS_DIR, f"{stem}.onnx")
        config_path = f"{model_path}.json"
        if os.path.exists(model_path) and os.path.exists(config_path):
            voice = PiperVoice.load(model_path, config_path=config_path)
            piper_voices[lang_key] = voice
            return voice, None
        return None, f"Piper voice model files missing for '{lang_key}' in {MODELS_DIR}"
    except Exception as e:
        sys.stderr.write(f"[Piper] Load error for {lang_key}: {e}\n")
        return None, f"Piper load error for '{lang_key}': {e}"


def clean_text(text: str, is_hindi: bool) -> str:
    text = re.sub(r"```[\s\S]*?```", "", text)
    text = re.sub(r"[*#_`~>]", "", text).replace("|", " ")
    text = re.sub(r"[\U00010000-\U0010ffff]", "", text)

    ord_map, point_label, punct, end_chars = ORDINALS["hi" if is_hindi else "en"]
    text = re.sub(
        r"^\s*(\d+)[\.\)]\s+",
        lambda m: f"{punct} {ord_map.get(m.group(1), f'{point_label} {m.group(1)}')}: ",
        text,
        flags=re.MULTILINE,
    )
    text = re.sub(r"^\s*[-•*]\s+", f"{punct} ", text, flags=re.MULTILINE)
    lines = [
        line + (punct if line[-1] not in end_chars else "")
        for raw in text.split("\n")
        if (line := raw.strip())
    ]
    text = re.sub(rf"{re.escape(punct)}{{2,}}", f"{punct} ", " ".join(lines))
    return re.sub(r"\s+", " ", text).strip()


async def synthesize_edge(text: str, voice_name: str) -> bytes:
    import edge_tts

    async def _stream() -> bytes:
        buf = bytearray()
        async for chunk in edge_tts.Communicate(text, voice_name, rate="+8%").stream():
            if chunk["type"] == "audio":
                buf.extend(chunk["data"])
        return bytes(buf)

    return await asyncio.wait_for(_stream(), timeout=EDGE_TTS_TIMEOUT_SEC)


def synthesize(text: str, language: str = "en", mode: str = "online") -> dict:
    is_hindi = language.startswith("hi") or bool(re.search(r"[\u0900-\u097F]", text))
    lang_key = "hi" if is_hindi else "en"
    cleaned = clean_text(text, is_hindi) or ("हेलो" if is_hindi else "Hello")

    errors: list[str] = []
    fallback_from = None

    if mode == "online":
        voice_name = "hi-IN-SwaraNeural" if is_hindi else "en-IN-NeerjaNeural"
        try:
            if importlib.util.find_spec("edge_tts") is None:
                raise RuntimeError(f"Python package 'edge_tts' is not installed in {sys.executable}")
            audio_bytes = asyncio.run(synthesize_edge(cleaned, voice_name))
            if len(audio_bytes) <= 200:
                raise RuntimeError(f"Edge Neural TTS returned empty audio ({len(audio_bytes)} bytes)")
            return {
                "ok": True,
                "audioBase64": base64.b64encode(audio_bytes).decode("ascii"),
                "mimeType": "audio/mpeg",
                "voice": voice_name,
                "provider": "edge-tts",
            }
        except asyncio.TimeoutError:
            msg = f"Edge Neural TTS timed out after {EDGE_TTS_TIMEOUT_SEC}s"
        except Exception as e:
            msg = str(e) if "edge_tts" in str(e) else f"Edge Neural TTS failed: {e}"
        errors.append(msg)
        sys.stderr.write(f"[tts_worker] {msg}; falling back to Piper.\n")
        fallback_from = "edge-tts"

    voice, piper_err = get_piper_voice(lang_key)
    if voice is None:
        errors.append(piper_err or f"Piper model not available for {language}")
        raise RuntimeError("; ".join(errors))

    out_buf = io.BytesIO()
    with wave.open(out_buf, "wb") as wav_file:
        voice.synthesize_wav(cleaned, wav_file)

    res = {
        "ok": True,
        "audioBase64": base64.b64encode(out_buf.getvalue()).decode("ascii"),
        "mimeType": "audio/wav",
        "voice": PIPER_MODELS[lang_key],
        "provider": "piper",
    }
    if fallback_from:
        res["fallbackFrom"] = fallback_from
        res["warning"] = errors[0] if errors else None
    return res


if __name__ == "__main__":
    if "--check" in sys.argv:
        print(json.dumps({"ok": True, "capabilities": check_capabilities()}))
        sys.exit(0)
    try:
        raw_input = sys.stdin.read()
        if not raw_input.strip():
            sys.exit(0)
        req = json.loads(raw_input)
        print(json.dumps(synthesize(req.get("text", ""), req.get("language", "en"), req.get("mode", "online"))))
    except Exception as err:
        sys.stderr.write(f"[tts_worker] Failed: {err}\n")
        print(json.dumps({
            "ok": False,
            "code": "TTS_UNAVAILABLE",
            "error": str(err),
            "diagnostics": check_capabilities(),
        }))
        sys.exit(1)
