"""bili-live 常驻 Whisper worker（本地 HTTP，不经过 Node 管道）。

启动一次加载 faster-whisper 模型，之后每次只发送音频路径和参数。
- 只监听 127.0.0.1
- 随机端口写入 port_file，Node 轮询读取
- 请求头 X-STT-Token 校验
- CUDA 不可用/显存不足自动回退 CPU int8
"""
import csv
import json
import os
import re
import sys
import tempfile
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from faster_whisper import WhisperModel  # noqa: E402
from transcribe import is_hallucination, wav_stats  # noqa: E402

MODEL = None
DEVICE = "cpu"
ENGINE = "faster-whisper-cpu"
LANGUAGE = None
TOKEN = ""
MODEL_LOCK = threading.Lock()

# YAMNet（AudioSet 分类）用于区分说话 / 唱歌 / 音乐。
YAMNET = None
YAMNET_INPUT = None
YAMNET_OUTPUT = None
YAMNET_LOCK = threading.Lock()
YAMNET_LABELS = {}
YAMNET_READY = False

# CAM++ 声纹：用于区分主播和连麦/别人的声音。
SPEAKER_MODEL = None
SPEAKER_READY = False
SPEAKER_LOCK = threading.Lock()
SPEAKER_BASE = ""


class SenseVoiceEngine:
    """把 FunASR/SenseVoice 包成和 WhisperModel 类似的 transcribe 接口。"""

    def __init__(self, model_dir):
        from funasr import AutoModel
        self.model = AutoModel(
            model=model_dir,
            device="cpu",
            ncpu=4,
            disable_update=True,
            trust_remote_code=True,
            vad_model=None,
            punc_model=None,
            spk_model=None,
        )

    def transcribe(self, audio, **kwargs):
        import soundfile as sf
        path = audio
        temp = None
        if not isinstance(audio, (str, os.PathLike)):
            temp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
            temp.close()
            sf.write(temp.name, audio, 16000)
            path = temp.name
        try:
            result = self.model.generate(
                input=path,
                cache={},
                # auto = 自动语种；指定 zh/en/ja/ko/yue 时才强制该语言。
                language=("auto" if LANGUAGE is None else LANGUAGE),
                use_itn=True,
                batch_size_s=60,
                merge_vad=True,
                merge_length_s=15,
            )
            duration = sf.info(path).duration
        finally:
            if temp is not None:
                try:
                    os.unlink(temp.name)
                except OSError:
                    pass
        text = ""
        if result:
            text = str(result[0].get("text") or "")
        text = re.sub(r"<\|[^|]+\|>", "", text).strip()
        class Seg:
            def __init__(self, value):
                self.text = value
                self.start = 0.0
                self.end = float(duration)
                self.avg_logprob = None
                self.no_speech_prob = None
        class Info:
            pass
        info = Info()
        info.duration = float(duration)
        return ([Seg(text)] if text else []), info


def is_sensevoice_dir(model_dir):
    return bool(model_dir) and os.path.isfile(os.path.join(model_dir, "model.pt")) \
        and os.path.isfile(os.path.join(model_dir, "config.yaml"))


def load_model(model_dir, requested_device, language):
    global MODEL, DEVICE, ENGINE, LANGUAGE
    raw_language = str(language or '').strip().lower()
    LANGUAGE = None if raw_language in ('', 'auto') else raw_language
    if is_sensevoice_dir(model_dir):
        MODEL = SenseVoiceEngine(model_dir)
        DEVICE = "cpu"
        ENGINE = "sensevoice-cpu"
        print("SenseVoice model ready", file=sys.stderr)
        return
    # Whisper 没有独立的 yue 语言码；粤语退回 zh，避免传非法语言。
    if LANGUAGE == "yue":
        LANGUAGE = "zh"
    requested_device = (requested_device or "auto").lower()
    if requested_device in ("auto", "cuda"):
        try:
            import ctranslate2
            if ctranslate2.get_cuda_device_count() > 0:
                # medium 在 6GB 显卡上与游戏/MAA 共存时，float16 容易 OOM；
                # int8_float16 更省显存，精度仍明显高于 small。
                MODEL = WhisperModel(model_dir, device="cuda", compute_type="int8_float16")
                DEVICE = "cuda"
                ENGINE = "faster-whisper-cuda"
                return
        except Exception as exc:  # noqa: BLE001
            print(f"CUDA load failed, fallback CPU: {exc}", file=sys.stderr)
    MODEL = WhisperModel(model_dir, device="cpu", compute_type="int8")
    DEVICE = "cpu"
    ENGINE = "faster-whisper-cpu"


def load_yamnet(base_dir):
    global YAMNET, YAMNET_INPUT, YAMNET_OUTPUT, YAMNET_LABELS, YAMNET_READY
    model_path = os.path.join(base_dir, "yamnet.tflite")
    labels_path = os.path.join(base_dir, "yamnet_labels.csv")
    if not (os.path.isfile(model_path) and os.path.isfile(labels_path)):
        print("YAMNet files missing, singing classifier disabled", file=sys.stderr)
        return
    try:
        from ai_edge_litert.interpreter import Interpreter
        with open(labels_path, encoding="utf-8") as f:
            YAMNET_LABELS = {
                int(row["index"]): row["display_name"]
                for row in csv.DictReader(f)
                if str(row.get("index", "")).isdigit()
            }
        YAMNET = Interpreter(model_path=model_path, num_threads=1)
        YAMNET.allocate_tensors()
        YAMNET_INPUT = YAMNET.get_input_details()[0]["index"]
        YAMNET_OUTPUT = YAMNET.get_output_details()[0]["index"]
        YAMNET_READY = True
        print("YAMNet singing classifier ready", file=sys.stderr)
    except Exception as exc:  # noqa: BLE001
        print(f"YAMNet load failed, singing classifier disabled: {exc}", file=sys.stderr)
        YAMNET = None
        YAMNET_READY = False


def load_speaker(base_dir):
    global SPEAKER_MODEL, SPEAKER_READY, SPEAKER_BASE
    model_dir = os.path.join(base_dir, "campplus")
    if not os.path.isfile(os.path.join(model_dir, "campplus_cn_common.bin")):
        print("CAM++ model missing, speaker separation disabled", file=sys.stderr)
        return
    try:
        from funasr import AutoModel
        SPEAKER_BASE = base_dir
        SPEAKER_MODEL = AutoModel(
            model=model_dir,
            device="cpu",
            ncpu=2,
            disable_update=True,
            trust_remote_code=False,
            vad_model=None,
            punc_model=None,
            spk_model=None,
        )
        SPEAKER_READY = True
        print("CAM++ speaker model ready", file=sys.stderr)
    except Exception as exc:  # noqa: BLE001
        print(f"CAM++ load failed, speaker separation disabled: {exc}", file=sys.stderr)
        SPEAKER_MODEL = None
        SPEAKER_READY = False


def speaker_dir():
    path = os.path.join(SPEAKER_BASE, "voiceprints")
    os.makedirs(path, exist_ok=True)
    return path


def speaker_ref_path(room_id):
    safe = "".join(ch for ch in str(room_id) if ch.isalnum() or ch in "_-") or "unknown"
    return os.path.join(speaker_dir(), f"{safe}.json")


def load_speaker_ref(room_id):
    try:
        with open(speaker_ref_path(room_id), encoding="utf-8") as f:
            data = json.load(f)
        vec = np.asarray(data.get("embedding") or [], dtype=np.float32)
        if vec.size:
            return vec / (np.linalg.norm(vec) or 1.0)
    except Exception:
        pass
    return None


def save_speaker_ref(room_id, vector):
    try:
        vec = np.asarray(vector, dtype=np.float32)
        vec = vec / (np.linalg.norm(vec) or 1.0)
        with open(speaker_ref_path(room_id), "w", encoding="utf-8") as f:
            json.dump({
                "roomId": str(room_id),
                "embedding": vec.tolist(),
                "at": int(__import__("time").time()),
            }, f, ensure_ascii=False)
    except Exception as exc:  # noqa: BLE001
        print(f"save speaker voiceprint failed: {exc}", file=sys.stderr)


def speaker_embedding(samples):
    if not SPEAKER_READY or SPEAKER_MODEL is None:
        return None
    if samples.ndim > 1:
        samples = samples.mean(axis=1)
    if len(samples) < 6400:  # 0.4s @ 16k
        return None
    with SPEAKER_LOCK:
        result = SPEAKER_MODEL.generate(
            input=np.asarray(samples, dtype=np.float32),
            fs=16000,
            batch_size=1,
            disable_pbar=True,
        )
    if not result:
        return None
    vec = result[0].get("spk_embedding")
    if vec is None:
        return None
    vec = vec.detach().cpu().numpy().reshape(-1).astype(np.float32)
    norm = float(np.linalg.norm(vec))
    return vec / norm if norm else None


def classify_speaker_segments(audio_path, segments, room_id, threshold):
    """用 CAM++ 给 Whisper 每个片段打主播/连麦标签；首个可用的主播片段作为声纹。"""
    if not SPEAKER_READY:
        return segments
    try:
        audio, sr = sf.read(audio_path, dtype="float32")
        if audio.ndim > 1:
            audio = audio.mean(axis=1)
        if sr != 16000:
            n = max(1, int(round(len(audio) * 16000 / sr)))
            audio = np.interp(
                np.linspace(0, len(audio) - 1, n, dtype=np.float32),
                np.arange(len(audio), dtype=np.float32),
                audio,
            ).astype(np.float32)
        ref = load_speaker_ref(room_id)
        out = []
        for seg in segments:
            item = dict(seg)
            start = float(item.get("start") or 0)
            end = float(item.get("end") or 0)
            chunk = audio[max(0, int(start * 16000)):max(0, int(end * 16000))]
            vec = speaker_embedding(chunk)
            if vec is None:
                out.append(item)
                continue
            if ref is None and len(chunk) >= 16000:
                save_speaker_ref(room_id, vec)
                ref = vec
                item["speaker"] = "streamer"
                item["score"] = 1.0
            elif ref is None:
                # 太短的第一段不当声纹，先按主播处理，等一段足够长的再注册
                item["speaker"] = "streamer"
                item["score"] = None
            else:
                score = float(np.dot(ref, vec))
                item["score"] = round(score, 4)
                item["speaker"] = "streamer" if score >= threshold else "guest"
            out.append(item)
        return out
    except Exception as exc:  # noqa: BLE001
        print(f"CAM++ classify failed: {exc}", file=sys.stderr)
        return segments


def read_wav_mono(path):
    with wave.open(path, "rb") as f:
        channels = f.getnchannels()
        width = f.getsampwidth()
        rate = f.getframerate()
        raw = f.readframes(f.getnframes())
    if width != 2:
        return np.zeros(0, dtype=np.float32), rate
    arr = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        arr = arr.reshape(-1, channels).mean(axis=1)
    return arr, rate


def summarize_audio_classes(samples):
    """把多个 VAD 片段的 AudioSet 概率合成一个可展示/可决策的均值。"""
    if not samples:
        return None
    keys = ("speech", "singing", "music")
    return {
        key: round(float(np.mean([float(x.get(key) or 0) for x in samples])), 4)
        for key in keys
    }


def analyze_vocal_features(arr, sr=16000):
    """轻量 F0 + HPSS 辅助特征：给 YAMNet 之外的人声/唱腔证据。

    不依赖 librosa。F0 用自相关估音高；HPSS 用 STFT 幅度谱的
    时间中值/频率中值近似分离谐波与打击成分，只算能量比，不做重建。
    """
    if arr is None or len(arr) < sr * 0.25:
        return None
    try:
        x = np.asarray(arr, dtype=np.float32)
        if x.ndim > 1:
            x = x.mean(axis=1)
        x = x[: sr * 20]
        x = x - float(np.mean(x))
        peak = float(np.max(np.abs(x))) if x.size else 0.0
        if peak <= 1e-6:
            return None
        x = x / peak

        # ── F0：40ms 窗、10ms hop、自相关峰 ───────────────────────────
        frame_len, hop, nfft = 640, 160, 2048
        if x.size < frame_len:
            return None
        frames = np.lib.stride_tricks.sliding_window_view(x, frame_len)[::hop]
        frames = frames * np.hanning(frame_len)[None, :]
        spec = np.fft.rfft(frames, n=nfft, axis=1)
        ac = np.fft.irfft(np.abs(spec) ** 2, n=nfft, axis=1)
        ac = ac / (ac[:, :1] + 1e-9)
        min_lag, max_lag = int(sr / 1000), int(sr / 65)
        seg = ac[:, min_lag:max_lag + 1]
        lags = np.argmax(seg, axis=1) + min_lag
        confidence = np.max(seg, axis=1)
        energy = np.sqrt(np.mean(frames ** 2, axis=1))
        voiced = (confidence >= 0.35) & (energy >= 0.008)
        f0 = np.zeros(len(frames), dtype=np.float32)
        f0[voiced] = sr / lags[voiced].astype(np.float32)
        voiced_ratio = float(np.mean(voiced)) if len(frames) else 0.0
        pitch_stability = 0.0
        f0_median = 0.0
        if np.sum(voiced) >= 3:
            vals = f0[voiced]
            f0_median = float(np.median(vals))
            semis = 12.0 * np.log2(np.maximum(vals, 1e-3) / max(f0_median, 1e-3))
            pitch_stability = float(max(0.0, 1.0 - min(1.0, float(np.std(semis)) / 4.0)))

        # ── HPSS：时间中值≈谐波，频率中值≈打击 ───────────────────────
        try:
            from scipy.ndimage import median_filter
            # HPSS 只取前 4 秒并降到 8k，足够判断音色，避免每段音频做重活。
            y = x[: sr * 4]
            if y.size >= 256:
                y = y[::2]
                _, _, z = __import__("scipy.signal", fromlist=["stft"]).stft(
                    y, fs=sr // 2, nperseg=256, noverlap=192,
                    window="hann", boundary=None
                )
                mag = np.abs(z).astype(np.float32)
                harm = median_filter(mag, size=(1, 15), mode="nearest")
                perc = median_filter(mag, size=(15, 1), mode="nearest")
                he = float(np.sum(harm ** 2))
                pe = float(np.sum(perc ** 2))
                harmonic_ratio = he / (he + pe + 1e-9)
                flatness = float(np.mean(
                    np.exp(np.mean(np.log(mag + 1e-6), axis=0))
                    / (np.mean(mag, axis=0) + 1e-6)
                ))
            else:
                harmonic_ratio, flatness = 0.0, 1.0
        except Exception:
            harmonic_ratio, flatness = 0.0, 1.0

        # 唱腔通常有明确基频、较稳定的音高、较强谐波。
        pitch_score = voiced_ratio * (0.45 + 0.55 * pitch_stability)
        tonal_score = max(0.0, min(1.0, harmonic_ratio))
        spectral_score = max(0.0, min(1.0, 1.0 - flatness))
        singing_likelihood = max(0.0, min(1.0,
            0.55 * pitch_score + 0.25 * tonal_score + 0.20 * spectral_score
        ))
        return {
            "available": True,
            "f0Median": round(f0_median, 1),
            "voicedRatio": round(voiced_ratio, 4),
            "pitchStability": round(pitch_stability, 4),
            "harmonicRatio": round(harmonic_ratio, 4),
            "spectralFlatness": round(flatness, 4),
            "singingLikelihood": round(singing_likelihood, 4),
        }
    except Exception as exc:  # noqa: BLE001
        print(f"vocal features failed: {exc}", file=sys.stderr)
        return None


def vocal_supports_lyric(vocal):
    """用 F0/HPSS 证据收紧“疑似歌词”，没有辅助特征时保持旧行为。"""
    if not vocal or not vocal.get("available"):
        return True
    return (
        vocal.get("voicedRatio", 0) >= 0.30
        and (
            vocal.get("pitchStability", 0) >= 0.35
            or vocal.get("singingLikelihood", 0) >= 0.50
        )
    )


def classify_singing_samples(arr):
    """每段取最多 6 个 0.975s 窗口，返回 AudioSet 的唱歌/音乐/说话概率。"""
    if not YAMNET_READY or arr is None or len(arr) == 0:
        return None
    try:
        size = 15600
        starts = list(range(0, max(1, len(arr) - size + 1), 7800))[:6]
        if not starts:
            starts = [0]
        speech_ids = [0, 1, 2, 3, 4, 5, 6, 7, 8]
        sing_ids = [24, 29, 30]
        music_ids = [132]
        speech_scores, sing_scores, music_scores = [], [], []
        with YAMNET_LOCK:
            for start in starts:
                window = arr[start:start + size]
                if window.size < size:
                    window = np.pad(window, (0, size - window.size))
                YAMNET.set_tensor(YAMNET_INPUT, window.astype(np.float32))
                YAMNET.invoke()
                scores = YAMNET.get_tensor(YAMNET_OUTPUT)[0]
                speech_scores.append(max(float(scores[i]) for i in speech_ids))
                sing_scores.append(max(float(scores[i]) for i in sing_ids))
                music_scores.append(max(float(scores[i]) for i in music_ids))
        return {
            "speech": round(float(np.mean(speech_scores)), 4),
            "singing": round(float(np.mean(sing_scores)), 4),
            "music": round(float(np.mean(music_scores)), 4),
        }
    except Exception as exc:  # noqa: BLE001
        print(f"YAMNet classify failed: {exc}", file=sys.stderr)
        return None


def classify_singing(audio):
    try:
        arr, rate = read_wav_mono(audio)
        if arr.size == 0:
            return None
        if rate != 16000:
            n = max(1, int(round(arr.size * 16000 / rate)))
            arr = np.interp(
                np.linspace(0, arr.size - 1, n, dtype=np.float32),
                np.arange(arr.size, dtype=np.float32),
                arr,
            ).astype(np.float32)
        return classify_singing_samples(arr)
    except Exception as exc:  # noqa: BLE001
        print(f"YAMNet classify failed: {exc}", file=sys.stderr)
        return None


def fallback_singing(text, duration, speech_sec):
    if not text and duration >= 1.0:
        return True
    if speech_sec > 0 and speech_sec < max(1.2, duration * 0.25) and len(text) <= 4:
        return True
    return False


def transcribe_sentences(audio, base, hotwords, beam, room_id, speaker_enabled,
                         speaker_threshold, classifier, vad_threshold=0.5,
                         speech_pad_ms=300, overlap_ms=250,
                         singing_threshold=0.28, music_threshold=0.60, singing_speech_max=0.40,
                         lyric_music_threshold=0.45, lyric_suspect_enabled=True,
                         vocal_features_enabled=True):
    """VAD 按停顿切成一句一段；静音/唱歌/纯音乐片段直接跳过。"""
    singing_threshold = max(0.05, min(0.95, float(singing_threshold or 0.28)))
    music_threshold = max(0.05, min(0.95, float(music_threshold or 0.60)))
    singing_speech_max = max(0.05, min(0.95, float(singing_speech_max or 0.40)))
    lyric_music_threshold = max(0.05, min(0.95, float(lyric_music_threshold or 0.45)))
    speech_pad_ms = max(0, min(1000, int(speech_pad_ms or 0)))
    overlap_ms = max(0, min(1000, int(overlap_ms or 0)))
    try:
        import soundfile as sf
        from faster_whisper.vad import VadOptions, get_speech_timestamps
        arr, sr = sf.read(audio, dtype="float32")
        if arr.ndim > 1:
            arr = arr.mean(axis=1)
        if sr != 16000:
            n = max(1, int(round(len(arr) * 16000 / sr)))
            arr = np.interp(
                np.linspace(0, len(arr) - 1, n, dtype=np.float32),
                np.arange(len(arr), dtype=np.float32),
                arr,
            ).astype(np.float32)
        spans = get_speech_timestamps(
            arr,
            vad_options=VadOptions(
                threshold=max(0.05, min(0.95, float(vad_threshold or 0.5))),
                min_speech_duration_ms=300,
                max_speech_duration_s=15,
                min_silence_duration_ms=500,
                speech_pad_ms=speech_pad_ms,
            ),
            sampling_rate=16000,
        )
        if not spans:
            base["silent"] = True
            base["segments"] = []
            return base

        vocal = analyze_vocal_features(arr) if vocal_features_enabled else None
        raw_segments = []
        class_samples = []
        music_seen = False
        speech_sec = 0.0
        overlap_samples = int(16000 * overlap_ms / 1000)
        for span in spans:
            # 每句向前重叠上一句尾部；开头也借此多带一点弱起音。
            start = max(0, int(span.get("start") or 0) - overlap_samples)
            end = max(start, int(span.get("end") or 0))
            chunk = arr[start:end]
            if chunk.size < 4800:  # 0.3s
                continue
            audio_class = classify_singing_samples(chunk) if classifier else None
            if audio_class:
                class_samples.append(audio_class)
                speech_p = audio_class["speech"]
                sing_p = audio_class["singing"]
                music_p = audio_class["music"]
                # 只有几乎没有人声时才在 VAD 段级直接跳过；正常说话带 BGM
                # 不能整句吞掉。唱歌判断在下面用整段均值 + 可调阈值做。
                if speech_p < 0.12 and (sing_p >= 0.30 or music_p >= 0.55):
                    music_seen = True
                    continue
            with MODEL_LOCK:
                segs, _info = MODEL.transcribe(
                    chunk,
                    language=LANGUAGE,
                    beam_size=beam,
                    best_of=beam,
                    temperature=0.0,
                    vad_filter=False,
                    without_timestamps=True,
                    condition_on_previous_text=False,
                    initial_prompt=None,
                    hotwords=(hotwords or None),
                )
                segs = list(segs)
            text = "".join(str(s.text or "") for s in segs).strip()
            if not text or is_hallucination(text):
                continue
            raw_segments.append({
                "start": start / 16000.0,
                "end": end / 16000.0,
                "text": text,
            })
            speech_sec += max(0.0, (end - start) / 16000.0)

        segments_out = raw_segments
        if speaker_enabled and room_id:
            segments_out = classify_speaker_segments(
                audio, raw_segments, room_id,
                max(0.0, min(1.0, float(speaker_threshold or 0.55))),
            )
        audio = summarize_audio_classes(class_samples)
        singing = False
        singing_reason = ""
        if music_seen and not segments_out:
            singing = True
            singing_reason = "music/no-speech"
        elif audio:
            # 有歌词的唱歌也会有转写文本，不能只看“有没有文本”。
            # 以 YAMNet 均值为准：singing 高、且 speech 不占主导时才判定。
            if audio["singing"] >= singing_threshold and audio["speech"] < singing_speech_max:
                singing = True
                singing_reason = (
                    f"singing={audio['singing']:.2f}>=阈值{singing_threshold:.2f} "
                    f"且 speech={audio['speech']:.2f}<{singing_speech_max:.2f}"
                )
            elif audio["music"] >= music_threshold and audio["speech"] < 0.25:
                # 人声偏小、音乐偏大时，YAMNet 会给出低 speech；但只要有
                # 正常时长的转写文本，就不该再把这一句按“纯音乐”吞掉。
                normal_text = bool(segments_out) and speech_sec >= max(0.8, float(base.get("duration", 0) or 0) * 0.12)
                if normal_text:
                    singing = False
                    singing_reason = (
                        f"music={audio['music']:.2f} 高但检测到正常转写"
                        f"（speech={audio['speech']:.2f}，{len(segments_out)} 段），按说话处理"
                    )
                else:
                    singing = True
                    singing_reason = (
                        f"music={audio['music']:.2f}>=阈值{music_threshold:.2f} "
                        f"且 speech={audio['speech']:.2f}<0.25"
                    )
            elif lyric_suspect_enabled and audio["music"] >= lyric_music_threshold and audio["speech"] >= 0.30:
                # 唱歌词时 speech 也可能很高；只要伴奏/音乐仍然明显，就不能
                # 直接把它当普通聊天，交给退出迟滞和重复歌词抑制处理。
                # 带 BGM 正常说话容易被这条误伤；有 F0/HPSS 证据时再收紧一次：
                # 没有清楚基频、音高不稳定、又不像唱腔，就不按歌词处理。
                vocal_ok = vocal_supports_lyric(vocal)
                if vocal_ok:
                    singing = True
                    singing_reason = (
                        f"疑似歌词：music={audio['music']:.2f}>=阈值{lyric_music_threshold:.2f} "
                        f"且 speech={audio['speech']:.2f}>=0.30"
                    )
                else:
                    singing_reason = (
                        f"歌词候选被唱腔辅助特征否决：music={audio['music']:.2f} "
                        f"speech={audio['speech']:.2f} "
                        f"pitchStability={vocal.get('pitchStability', 0):.2f} "
                        f"singingLikelihood={vocal.get('singingLikelihood', 0):.2f}"
                    )
        base.update({
            "text": " ".join(x["text"] for x in segments_out).strip(),
            "segments": segments_out,
            "speaker": bool(speaker_enabled and SPEAKER_READY),
            "engine": ENGINE,
            "speech_sec": round(speech_sec, 2),
            "audio": audio,
            "vocal": vocal,
            "singing": singing,
            "singing_reason": singing_reason,
            "silent": not segments_out and not music_seen and not singing,
        })
        return base
    except Exception as exc:  # noqa: BLE001
        print(f"sentence VAD failed, fallback whole audio: {exc}", file=sys.stderr)
        return None


def transcribe(audio, hotwords="", beam=2, silence_rms=0.01, classifier=True,
               room_id="", speaker_enabled=False, speaker_threshold=0.55,
               sentence_mode=False, vad_threshold=0.5, speech_pad_ms=300, overlap_ms=250,
               singing_threshold=0.28, music_threshold=0.60, singing_speech_max=0.40,
               lyric_music_threshold=0.45, lyric_suspect_enabled=True,
               vocal_features_enabled=True):
    hotwords = str(hotwords or "").strip()[:300]
    beam = max(1, min(5, int(beam or 2)))
    silence_rms = float(silence_rms or 0.01)
    singing_threshold = max(0.05, min(0.95, float(singing_threshold or 0.28)))
    music_threshold = max(0.05, min(0.95, float(music_threshold or 0.60)))
    singing_speech_max = max(0.05, min(0.95, float(singing_speech_max or 0.40)))
    lyric_music_threshold = max(0.05, min(0.95, float(lyric_music_threshold or 0.45)))
    rms, duration = wav_stats(audio)
    base = {
        "text": "",
        "silent": bool(duration > 0 and rms < silence_rms),
        "singing": False,
        "duration": round(duration, 2),
        "speech_sec": 0.0,
        "rms": round(rms, 5),
        "engine": ENGINE,
        "vocal": None,
        "classifier_ready": bool(YAMNET_READY),
        "speaker_ready": bool(SPEAKER_READY),
    }
    if base["silent"]:
        return base

    if sentence_mode:
        sentence_result = transcribe_sentences(
            audio, base, hotwords, beam, room_id,
            speaker_enabled, speaker_threshold, classifier, vad_threshold,
            speech_pad_ms, overlap_ms,
            singing_threshold, music_threshold, singing_speech_max,
            lyric_music_threshold, lyric_suspect_enabled, vocal_features_enabled,
        )
        if sentence_result is not None:
            return sentence_result

    if vocal_features_enabled:
        try:
            v_arr, v_rate = read_wav_mono(audio)
            if v_rate != 16000 and v_arr.size:
                n = max(1, int(round(v_arr.size * 16000 / v_rate)))
                v_arr = np.interp(
                    np.linspace(0, v_arr.size - 1, n, dtype=np.float32),
                    np.arange(v_arr.size, dtype=np.float32),
                    v_arr,
                ).astype(np.float32)
            base["vocal"] = analyze_vocal_features(v_arr)
        except Exception as exc:  # noqa: BLE001
            print(f"vocal features failed, ignored: {exc}", file=sys.stderr)

    audio_class = classify_singing(audio) if classifier else None
    if audio_class:
        base["audio"] = audio_class
        speech_p = audio_class["speech"]
        sing_p = audio_class["singing"]
        music_p = audio_class["music"]
        # 只有几乎没有人声、且音乐/唱歌概率很高时才跳过。
        # 背景 BGM 很响但主播在说话时，YAMNet 也会给 music/singing 高分，
        # 不能因此把整段语音丢掉；是否幻觉交给 Whisper 文本过滤。
        if speech_p < 0.12 and (sing_p >= 0.30 or music_p >= 0.55):
            base["singing"] = True
            base["singing_reason"] = (
                f"no-speech 且 singing={sing_p:.2f}/music={music_p:.2f}"
            )
            base["text"] = ""
            base["skipped"] = "music"
            return base

    with MODEL_LOCK:
        segments, info = MODEL.transcribe(
            audio,
            language=LANGUAGE,
            beam_size=beam,
            best_of=beam,
            temperature=0.0,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 300, "threshold": max(0.05, min(0.95, float(vad_threshold or 0.5)))},
            without_timestamps=False,
            condition_on_previous_text=False,
            initial_prompt=None,
            hotwords=(hotwords or None),
        )
        segs = list(segments)

    text = "".join(str(s.text or "") for s in segs).strip()
    if is_hallucination(text):
        text = ""
        base["hallucination"] = True
    speech_sec = sum(max(0.0, float(s.end) - float(s.start)) for s in segs)
    logprobs = [float(s.avg_logprob) for s in segs if s.avg_logprob is not None]
    no_speech = [float(s.no_speech_prob) for s in segs if s.no_speech_prob is not None]
    raw_segments = []
    for s in segs:
        segment_text = str(s.text or "").strip()
        if not segment_text or is_hallucination(segment_text):
            continue
        raw_segments.append({
            "start": float(s.start),
            "end": float(s.end),
            "text": segment_text,
        })
    segments_out = raw_segments
    if speaker_enabled and room_id:
        segments_out = classify_speaker_segments(
            audio, raw_segments, room_id, max(0.0, min(1.0, float(speaker_threshold or 0.55)))
        )
    base.update({
        "text": text,
        "segments": segments_out,
        "speaker": bool(speaker_enabled and SPEAKER_READY),
        "engine": ENGINE,
        "duration": float(getattr(info, "duration", 0.0) or 0.0),
        "speech_sec": float(speech_sec),
        "avg_logprob": round(sum(logprobs) / len(logprobs), 3) if logprobs else None,
        "no_speech_prob": round(sum(no_speech) / len(no_speech), 3) if no_speech else None,
    })
    if audio_class:
        speech_p = audio_class["speech"]
        sing_p = audio_class["singing"]
        music_p = audio_class["music"]
        vocal_ok = vocal_supports_lyric(base.get("vocal"))
        if lyric_suspect_enabled and music_p >= lyric_music_threshold and speech_p >= 0.30 and vocal_ok:
            base["singing"] = True
            base["singing_reason"] = (
                f"疑似歌词：music={music_p:.2f}>=阈值{lyric_music_threshold:.2f} "
                f"且 speech={speech_p:.2f}>=0.30"
            )
        elif speech_p >= 0.30 and speech_p > max(sing_p, music_p) * 1.15:
            base["singing"] = False
            base["singing_reason"] = f"speech={speech_p:.2f} 占主导"
        elif sing_p >= singing_threshold and speech_p < singing_speech_max:
            base["singing"] = True
            base["singing_reason"] = (
                f"singing={sing_p:.2f}>=阈值{singing_threshold:.2f} "
                f"且 speech={speech_p:.2f}<{singing_speech_max:.2f}"
            )
        elif music_p >= music_threshold and speech_p < 0.25:
            normal_text = bool(segments_out) and speech_sec >= max(0.8, float(base.get("duration", 0) or 0) * 0.12)
            if normal_text:
                base["singing"] = False
                base["singing_reason"] = (
                    f"music={music_p:.2f} 高但检测到正常转写"
                    f"（speech={speech_p:.2f}，{len(segments_out)} 段），按说话处理"
                )
            else:
                base["singing"] = True
                base["singing_reason"] = (
                    f"music={music_p:.2f}>=阈值{music_threshold:.2f} 且 speech={speech_p:.2f}<0.25"
                )
        elif lyric_suspect_enabled and music_p >= lyric_music_threshold and speech_p >= 0.30 and vocal_ok:
            base["singing"] = True
            base["singing_reason"] = (
                f"疑似歌词：music={music_p:.2f}>=阈值{lyric_music_threshold:.2f} "
                f"且 speech={speech_p:.2f}>=0.30"
            )
        else:
            base["singing"] = fallback_singing(text, duration, speech_sec)
            base["singing_reason"] = "fallback: 无文本/语音占比过低" if base["singing"] else "判为非唱歌"
    else:
        base["singing"] = fallback_singing(text, duration, speech_sec)
        base["singing_reason"] = "fallback: 无文本/语音占比过低" if base["singing"] else "判为非唱歌"
    return base


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        # 不往 stdout/stderr 刷访问日志（Node 侧不需要）
        return

    def _send(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"ok": True, "device": DEVICE, "engine": ENGINE})
        else:
            self._send(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path != "/transcribe":
            self._send(404, {"ok": False, "error": "not found"})
            return
        if TOKEN and self.headers.get("x-stt-token", "") != TOKEN:
            self._send(403, {"ok": False, "error": "bad token"})
            return
        try:
            length = int(self.headers.get("content-length") or 0)
            body = json.loads(self.rfile.read(length) or b"{}")
            audio = str(body.get("audio") or "")
            if not audio or not os.path.isfile(audio):
                self._send(400, {"ok": False, "error": "audio not found"})
                return
            result = transcribe(
                audio,
                hotwords=body.get("hotwords") or "",
                beam=body.get("beam") or 2,
                silence_rms=body.get("silenceRms") or 0.01,
                classifier=body.get("classifier", True) is not False,
                room_id=body.get("roomId") or "",
                speaker_enabled=body.get("speakerEnabled") is True,
                speaker_threshold=body.get("speakerThreshold") or 0.55,
                sentence_mode=body.get("sentenceMode") is True,
                vad_threshold=body.get("vadThreshold") or 0.5,
                speech_pad_ms=body.get("sttSpeechPadMs") if body.get("sttSpeechPadMs") is not None else 300,
                overlap_ms=body.get("sttOverlapMs") if body.get("sttOverlapMs") is not None else 250,
                singing_threshold=body.get("singingThreshold") or 0.28,
                music_threshold=body.get("musicThreshold") or 0.60,
                singing_speech_max=body.get("singingSpeechMax") or 0.40,
                lyric_music_threshold=body.get("lyricMusicThreshold") or 0.45,
                lyric_suspect_enabled=body.get("lyricSuspectEnabled", True) is not False,
                vocal_features_enabled=body.get("vocalFeaturesEnabled", True) is not False,
            )
            self._send(200, {"ok": True, **result})
        except Exception as exc:  # noqa: BLE001
            self._send(500, {"ok": False, "error": str(exc)})


def main():
    if len(sys.argv) < 6:
        print("usage: transcribe_server.py <model_dir> <device> <language> <port_file> <token>", file=sys.stderr)
        return 2
    model_dir = sys.argv[1]
    requested_device = sys.argv[2]
    language = (sys.argv[3] or "").strip() or None
    port_file = sys.argv[4]
    token = sys.argv[5]
    # 模型可以放在 models/，YAMNet / CAM++ 固定在 data/bili-live/。
    asset_dir = (sys.argv[6] if len(sys.argv) > 6 else "").strip()
    if not asset_dir:
        asset_dir = os.path.dirname(os.path.abspath(model_dir.rstrip("/\\")))
    global TOKEN
    TOKEN = token
    load_model(model_dir, requested_device, language)
    load_yamnet(asset_dir)
    load_speaker(asset_dir)
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    with open(port_file, "w", encoding="utf-8") as f:
        f.write(str(server.server_port))
    print(f"ready {server.server_port} {ENGINE}", flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
