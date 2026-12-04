"""Render the offline timer audio using Supertonic 3.

Pass a local directory with the official py/helper.py, onnx model assets and
voice_styles/F2.json. See https://github.com/supertone-oss-archive/supertonic.
Only generated WAV audio, not the model or helper, is included in the site.
"""
import argparse
import base64
import io
import json
import math
from pathlib import Path
import sys
import wave

import numpy as np
from scipy.signal import resample_poly

RATE = 24000
NUMBERS = "ten nine eight seven six five four three two one".split()
PROMPTS = {
    "rest": "Rest.",
    "start": "Start.",
    "done": "You are all done.",
    "start:Narrow Squat": "Start narrow squats.",
    "start:Hammer Curl": "Start hammer curl.",
    "start:Overhead Tricep Extensions": "Start overhead triceps extensions.",
}


def render(tts, style, phrase, speed):
    audio, _ = tts(phrase, "en", style, total_step=14, speed=speed)
    sound = audio.reshape(-1)
    gcd = math.gcd(RATE, tts.sample_rate)
    sound = resample_poly(sound, RATE//gcd, tts.sample_rate//gcd)
    active = np.flatnonzero(np.abs(sound) > .002)
    if not active.size:
        raise ValueError(f"No speech for {phrase!r}")
    # Move the start/end points out into the quiet region, never into speech.
    sound = sound[max(0, active[0]-RATE//25):active[-1]+RATE//16].copy()
    ramp = np.linspace(0, 1, RATE//100)
    sound[:len(ramp)] *= ramp
    sound[-len(ramp):] *= ramp[::-1]
    peak = np.max(np.abs(sound))
    return sound * (.68 / peak)


def encode(sound):
    output = io.BytesIO()
    with wave.open(output, "wb") as dest:
        dest.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        dest.writeframes(np.rint(sound.clip(-1, 1)*32767).astype("<i2").tobytes())
    return base64.b64encode(output.getvalue()).decode("ascii")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("model_dir", type=Path)
    args = p.parse_args()
    root = args.model_dir.resolve()
    sys.path.insert(0, str(root))
    from helper import load_text_to_speech, load_voice_style
    from onnxruntime import SessionOptions, set_default_logger_severity
    set_default_logger_severity(3)
    # The official helper normally leaves the runtime thread limit unset.
    import helper
    def limited_threads():
        opts = SessionOptions()
        opts.intra_op_num_threads = 4
        opts.inter_op_num_threads = 1
        return opts
    helper.ort.SessionOptions = limited_threads
    np.random.seed(2026)
    tts = load_text_to_speech(str(root/"onnx"))
    style = load_voice_style([str(root/"voice_styles/F2.json")])
    track = np.zeros(10*RATE, dtype=np.float32)
    for i, word in enumerate(NUMBERS):
        for speed in (1.08, 1.18, 1.28):
            word_audio = render(tts, style, word.capitalize()+".", speed)
            if len(word_audio) < .80*RATE:
                break
        if not .20*RATE < len(word_audio) < .80*RATE:
            raise ValueError(f"{word}: full word cannot fit in a beat")
        at = i*RATE
        track[at:at+len(word_audio)] = word_audio
        print(f"{word}: {len(word_audio)/RATE:.3f}s at {i}s", flush=True)
    clips = {"countdown": encode(track)}
    # Select the same clean takes as the pronunciation check. These NumPy
    # random states are independent of the duration retries for the numbers.
    state = np.random.get_state()
    np.random.seed(314)
    render(tts, style, "Start the narrow squat.", 1.03)
    narrow = render(tts, style, PROMPTS["start:Narrow Squat"], 1.03)
    render(tts, style, "Start. Narrow squat.", 1.03)
    render(tts, style, "All done!", 1.03)
    done = render(tts, style, PROMPTS["done"], 1.03)
    checked = {"start:Narrow Squat":narrow, "done":done}
    np.random.set_state(state)
    originals = {"start:Narrow Squat":"Start narrow squat.", "done":"All done."}
    for key, phrase in PROMPTS.items():
        original = render(tts, style, originals.get(key,phrase), 1.03)
        spoken = checked.get(key, original)
        if not .20*RATE < len(spoken) < 3*RATE:
            raise ValueError(f"{phrase}: unexpected duration")
        clips[key] = encode(spoken)
        print(f"{phrase} {len(spoken)/RATE:.3f}s", flush=True)
    np.random.seed(11)
    render(tts, style, "Time.", 1.10)
    render(tts, style, "Time!", 1.15)
    clips["time"] = encode(render(tts, style, "Time.", 1.23))
    out = Path(__file__).resolve().parents[1]/"dist"/"voice-track-time.js"
    out.write_text("// Supertonic 3 (F2); see tools/render-countdown.py.\n"+
                   "globalThis.TimerVoiceAssets = Object.freeze("+json.dumps(clips,indent=2)+");\n")


if __name__ == "__main__":
    main()
