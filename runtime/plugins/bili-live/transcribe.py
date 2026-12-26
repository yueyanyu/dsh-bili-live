"""bili-live 的本地语音转写器（faster-whisper 优先，openai-whisper 兜底）。

调用：
  python transcribe.py <audio> <out.json> <model> <language> \
      [engine] [faster_model_dir] [cache_dir] [silence_rms]

输出 JSON：
  {text, silent, singing, duration, speech_sec, rms, engine}

静音直接在本地 RMS 判断，不加载模型；唱歌/音乐用 VAD 语音时长比例做启发式判断。
"""
import json
import os
import re
import sys
import wave


def wav_stats(path):
    try:
        with wave.open(path, "rb") as w:
            channels = w.getnchannels()
            width = w.getsampwidth()
            rate = w.getframerate()
            frames = w.getnframes()
            raw = w.readframes(frames)
        duration = (frames / rate) if rate else 0.0
        if width != 2 or not raw:
            return 0.0, duration
        import numpy as np

        arr = np.frombuffer(raw, dtype="<i2").astype("float32") / 32768.0
        rms = float((arr * arr).mean() ** 0.5) if arr.size else 0.0
        return rms, float(duration)
    except Exception:
        return 0.0, 0.0


def write_result(path, result):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False)


def prompt_for(language, hotwords=""):
    # 不要把「以下是简体中文」「热词/人名：」或房间标题写进 initial_prompt。
    # Whisper 会把这些提示词当成前文复读出来，形成固定幻觉文本。
    return None


def is_hallucination(text):
    """拦截 Whisper 在音乐/静音上常见的固定复读。"""
    t = re.sub(r"\s+", "", str(text or ""))
    if not t:
        return False
    if "以下是简体中文" in t:
        return True
    # 音乐视频片头/片尾最常见的作词作曲编曲刷屏
    credits = re.findall(r"(作词|作曲|编曲)", t)
    if credits and (
        len(credits) >= 2
        or t.startswith(("作词", "作曲", "编曲"))
        or re.search(r"(作词|作曲|编曲)[:：]", t)
    ):
        return True
    if re.search(r"(感谢观看|请订阅|请关注|点赞投币收藏|字幕由|字幕组|本视频由)", t):
        return True
    # 同一短语重复 4 次以上（例如 编曲・编曲・编曲...）
    if re.search(r"(.{2,10})\1{3,}", t):
        return True
    # 字符种类少且很长：典型复读/乱码
    if len(t) >= 20 and len(set(t)) / len(t) < 0.28:
        return True
    return False


def transcribe_faster(audio, model_name, language, model_dir, hotwords="", beam=2, requested_device="auto", vad_threshold=0.5):
    from faster_whisper import WhisperModel

    device = "cpu"
    compute = "int8"
    if requested_device in ("auto", "cuda"):
        try:
            import ctranslate2
            if ctranslate2.get_cuda_device_count() > 0:
                device = "cuda"
                compute = "int8_float16"
        except Exception:
            pass

    model = None
    if device == "cuda":
        try:
            model = WhisperModel(model_dir, device="cuda", compute_type=compute)
        except Exception as exc:  # noqa: BLE001
            print(f"CUDA Whisper failed, fallback CPU: {exc}", file=sys.stderr)
            device = "cpu"
            compute = "int8"
    if model is None:
        model = WhisperModel(model_dir, device="cpu", compute_type="int8")

    raw_language = str(language or '').strip().lower()
    whisper_language = None if raw_language in ('', 'auto') else ('zh' if raw_language == 'yue' else raw_language)
    segments, info = model.transcribe(
        audio,
        language=whisper_language,
        beam_size=beam,
        best_of=beam,
        temperature=0.0,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 300, "threshold": float(vad_threshold or 0.5)},
        without_timestamps=True,
        condition_on_previous_text=False,
        initial_prompt=prompt_for(language, hotwords),
        hotwords=(hotwords or None),
    )
    segs = list(segments)
    text = "".join(str(s.text or "") for s in segs).strip()
    speech_sec = sum(max(0.0, float(s.end) - float(s.start)) for s in segs)
    logprobs = [float(s.avg_logprob) for s in segs if s.avg_logprob is not None]
    no_speech = [float(s.no_speech_prob) for s in segs if s.no_speech_prob is not None]
    return {
        "text": text,
        "engine": f"faster-whisper-{device}",
        "duration": float(getattr(info, "duration", 0.0) or 0.0),
        "speech_sec": float(speech_sec),
        "avg_logprob": round(sum(logprobs) / len(logprobs), 3) if logprobs else None,
        "no_speech_prob": round(sum(no_speech) / len(no_speech), 3) if no_speech else None,
    }


def transcribe_openai(audio, model_name, language, cache_dir, hotwords="", beam=2):
    import whisper  # type: ignore

    model = whisper.load_model(model_name, download_root=cache_dir)
    result = model.transcribe(
        audio,
        language=language,
        fp16=False,
        beam_size=beam,
        best_of=beam,
        temperature=0.0,
        without_timestamps=True,
        condition_on_previous_text=False,
        initial_prompt=prompt_for(language, hotwords),
        verbose=False,
    )
    text = str(result.get("text") or "").strip()
    segments = result.get("segments") or []
    speech_sec = sum(
        max(0.0, float(s.get("end", 0)) - float(s.get("start", 0)))
        for s in segments
        if isinstance(s, dict)
    )
    return {"text": text, "engine": "openai-whisper", "duration": 0.0, "speech_sec": float(speech_sec)}


def is_sensevoice_dir(path):
    return bool(path) and os.path.isfile(os.path.join(path, "model.pt")) and os.path.isfile(os.path.join(path, "config.yaml"))


def transcribe_sensevoice(audio, language, model_dir):
    from funasr import AutoModel
    import soundfile as sf

    model = AutoModel(
        model=model_dir,
        device="cpu",
        ncpu=4,
        disable_update=True,
        trust_remote_code=True,
        vad_model=None,
        punc_model=None,
        spk_model=None,
    )
    result = model.generate(
        input=audio,
        cache={},
        # auto = 自动语种；指定 zh/en/ja/ko/yue 时才强制该语言。
        language=("auto" if str(language or '').strip().lower() in ('', 'auto') else str(language).strip().lower()),
        use_itn=True,
        batch_size_s=60,
        merge_vad=True,
        merge_length_s=15,
    )
    text = ""
    if result:
        text = re.sub(r"<\|[^|]+\|>", "", str(result[0].get("text") or "")).strip()
    duration = float(sf.info(audio).duration)
    return {
        "text": text,
        "engine": "sensevoice-cpu",
        "duration": duration,
        "speech_sec": duration if text else 0.0,
    }


def main() -> int:
    if len(sys.argv) < 5:
        print("usage: transcribe.py <audio> <out.json> <model> <language> [engine] [faster_dir] [cache] [silence_rms] [hotwords] [beam] [device] [vad_threshold]", file=sys.stderr)
        return 2

    audio = sys.argv[1]
    out_path = sys.argv[2]
    model_name = sys.argv[3] or "small"
    language = (sys.argv[4] or "").strip() or None
    engine = (sys.argv[5] if len(sys.argv) > 5 else "auto").strip().lower() or "auto"
    faster_dir = (sys.argv[6] if len(sys.argv) > 6 else "").strip()
    cache_dir = (sys.argv[7] if len(sys.argv) > 7 else "").strip() or None
    silence_rms = float((sys.argv[8] if len(sys.argv) > 8 else "0.01") or 0.01)
    hotwords = (sys.argv[9] if len(sys.argv) > 9 else "").strip()[:300]
    beam = max(1, min(5, int((sys.argv[10] if len(sys.argv) > 10 else "2") or 2)))
    requested_device = (sys.argv[11] if len(sys.argv) > 11 else "auto").strip().lower() or "auto"
    vad_threshold = float((sys.argv[12] if len(sys.argv) > 12 else "0.5") or 0.5)

    rms, duration = wav_stats(audio)
    base = {
        "text": "",
        "silent": bool(duration > 0 and rms < silence_rms),
        "singing": False,
        "duration": round(duration, 2),
        "speech_sec": 0.0,
        "rms": round(rms, 5),
        "engine": "none",
    }
    if base["silent"]:
        write_result(out_path, base)
        return 0

    try:
        result = None
        want_faster = engine in ("auto", "faster", "faster-whisper")
        local_model = os.path.join(faster_dir, "model.bin") if faster_dir else ""
        if want_faster and is_sensevoice_dir(faster_dir):
            try:
                result = transcribe_sensevoice(audio, language, faster_dir)
            except Exception as exc:  # noqa: BLE001
                print(f"SenseVoice failed, fallback: {exc}", file=sys.stderr)
        elif want_faster and local_model and os.path.exists(local_model):
            try:
                result = transcribe_faster(audio, model_name, language, faster_dir, hotwords, beam, requested_device, vad_threshold)
            except Exception as exc:  # noqa: BLE001
                print(f"faster-whisper failed, fallback: {exc}", file=sys.stderr)
        if result is None:
            result = transcribe_openai(audio, model_name, language, cache_dir, hotwords, beam)

        base.update(result)
        # 先过滤 Whisper 的固定复读，再做唱歌启发式。
        text = str(base.get("text") or "").strip()
        if is_hallucination(text):
            base["text"] = ""
            base["hallucination"] = True
            text = ""
        # 唱歌/纯音乐启发式：有能量、但 VAD 判断出的“语音时长”很少，且几乎没字。
        speech_sec = float(base.get("speech_sec") or 0)
        if not text and duration >= 1.0:
            base["singing"] = True
        elif speech_sec > 0 and speech_sec < max(1.2, duration * 0.25) and len(text) <= 4:
            base["singing"] = True
        # 纯音乐常常整段没有语音；有歌词的唱歌可能仍有少量转写，保守地只标一次。
        write_result(out_path, base)
        return 0
    except Exception as exc:  # noqa: BLE001
        base["error"] = str(exc)
        write_result(out_path, base)
        print(f"transcribe failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
