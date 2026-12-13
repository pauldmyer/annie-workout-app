"""Render "Start <name>." clips (and "Starting in.") in Annie's approved timer voice.

Same voice and processing as the approved recording: Supertonic 3, voice style F2, speed 1.03,
24 kHz mono 16-bit, trimmed to speech with the same margins and 10 ms ramps, peak-normalized
to .68. The render/encode functions are LOADED from reference/annie-timer/tools/render-countdown.py
(that file is never changed), and the model is set up exactly as its main() does.

The model lives OUTSIDE the repo (default ~/.cache/annie-voice/supertonic-3: the official
py/helper.py, onnx/ and voice_styles/F2.json from Hugging Face Supertone/supertonic-3).
Only the WAVs and public/timer/names/manifest.json are committed.

    ~/.cache/annie-voice/venv/bin/python tools/render-names.py            # render what's missing
    ~/.cache/annie-voice/venv/bin/python tools/render-names.py --only goblet-squat   # one clip
    ~/.cache/annie-voice/venv/bin/python tools/render-names.py --all      # everything again
Each move also gets an "Or <name>." clip (id "or-<exercise id>"), for "or" moves ("Bike or Run").

Each phrase has a FIXED seed (derived from its text), so a re-render reproduces the same take.
To get a different take, or change the wording, edit tools/voice-overrides.json
({"<id>": {"seed": 123, "spoken": "..."}}) and run with --only <id>. Then listen
(Studio → Voice check in `npm run dev`) before shipping.
"""
import argparse
import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import wave

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = ROOT / "reference/annie-timer/tools/render-countdown.py"
BANK = ROOT / "shared/bank-imported.json"
OVERRIDES = ROOT / "tools/voice-overrides.json"
OUT = ROOT / "public/timer/names"
MANIFEST = OUT / "manifest.json"
SPEED = 1.03
STYLE = "F2"
DEFAULT_MODEL = Path(os.environ.get("ANNIE_VOICE_MODEL", Path.home() / ".cache/annie-voice/supertonic-3"))

# The three names recorded in voice-track-time.js: approved, never re-rendered (mapped by id in the app).
BUILTIN = {"narrow-squat", "hammer-curl", "overhead-tricep-extensions"}

# Block items without an exercise of their own, found in the app by their step name.
BLOCK_ITEMS = [
    ("block-cardio", "cardio", ["Cardio"]),
    ("block-run-or-farmer-carry", "run or farmer carry", ["Run or Farmer Carry"]),
    ("block-plank", "plank", ["Plank"]),
    ("block-run", "run", ["Run"]),
    # The 14 closing stretches (shared/template-defaults.ts → STRETCHES; Paul's doc, Dec 6 2026).
    ("block-childs-pose", "child's pose", ["Child’s Pose", "Child's Pose"]),
    ("block-cat-cow", "cat cow", ["Cat Cow"]),
    ("block-straight-leg-up", "straight leg up", ["Straight Leg Up"]),
    ("block-leg-crossover", "leg crossover", ["Leg Crossover"]),
    ("block-figure-4", "figure four", ["Figure 4"]),
    ("block-runner-lunge", "runner lunge", ["Runner Lunge"]),
    ("block-pull-back", "pull back", ["Pull Back"]),
    ("block-standing-quad-stretch", "standing quad stretch", ["Standing Quad Stretch"]),
]
LEAD_IN = ("lead-starting-in", "Starting in ten seconds.")  # keep in step with TIMER_DEFAULTS.leadIn.countSeconds
# A workout that opens with its warm-up (Luke, Dec 8 2026). Same rule.
LEAD_IN_WARMUP = ("lead-starting-warmup-in", "Starting warm-up in ten seconds.")


def load_reference():
    """render() and encode() from the approved reference script, unchanged."""
    sys.dont_write_bytecode = True  # never leave a __pycache__ inside reference/
    spec = importlib.util.spec_from_file_location("render_countdown", REFERENCE)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def load_model(root):
    """Exactly as render-countdown.py main() sets up the model."""
    sys.path.insert(0, str(root))
    from helper import load_text_to_speech, load_voice_style
    from onnxruntime import SessionOptions, set_default_logger_severity
    set_default_logger_severity(3)
    import helper

    def limited_threads():
        opts = SessionOptions()
        opts.intra_op_num_threads = 4
        opts.inter_op_num_threads = 1
        return opts
    helper.ort.SessionOptions = limited_threads
    tts = load_text_to_speech(str(root / "onnx"))
    style = load_voice_style([str(root / f"voice_styles/{STYLE}.json")])
    return tts, style


def seed_for(phrase):
    return int(hashlib.sha256(phrase.encode()).hexdigest()[:8], 16) % 100000


def jobs():
    """Every clip the app wants: id → (phrase, names)."""
    overrides = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    bank = json.loads(BANK.read_text())["exercises"]
    out = {}
    for e in bank:
        if e["id"] in BUILTIN:
            continue
        spoken = overrides.get(e["id"], {}).get("spoken") or e.get("spoken") or e["name"].lower()
        out[e["id"]] = (f"Start {spoken}.", None)
    # "Or <name>." for every move (Luke, Dec 11 2026): an "or" move says "Start bike." then "Or run."
    # (the app joins the two clips; src/timer/voice-clips.ts). The three built-in names get one too.
    for e in bank:
        spoken = overrides.get(e["id"], {}).get("spoken") or e.get("spoken") or e["name"].lower()
        out[f"or-{e['id']}"] = (f"Or {spoken}.", None)
    for cid, spoken, names in BLOCK_ITEMS:
        spoken = overrides.get(cid, {}).get("spoken") or spoken
        out[cid] = (f"Start {spoken}.", names)
    for lid, phrase in (LEAD_IN, LEAD_IN_WARMUP):
        out[lid] = (overrides.get(lid, {}).get("spoken") or phrase, None)
    return out, overrides


SELFTEST_ID = "goblet-squat"


def selftest(args, ref, todo, overrides, np):
    """Render one committed clip again, in memory, and compare it with the committed WAV.

    A different machine rounds a little differently (at most a step or two of 32768), so the test is:
    the same length, and every sample within 4. A different model, voice style, speed or processing
    changes the length or the samples by far more. Writes nothing.
    """
    phrase, _ = todo[SELFTEST_ID]
    seed = overrides.get(SELFTEST_ID, {}).get("seed", seed_for(phrase))
    tts, style = load_model(args.model)
    np.random.seed(seed)
    sound = ref.render(tts, style, phrase, SPEED)
    new = base64.b64decode(ref.encode(sound))
    def samples(data):
        with wave.open(io.BytesIO(data)) as w:
            return w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.int32)
    rate_a, a = samples((OUT / f"{SELFTEST_ID}.wav").read_bytes())
    rate_b, b = samples(new)
    if rate_a != rate_b or len(a) != len(b):
        sys.exit(f"NOT the same voice: {phrase!r} came out {len(b) / rate_b:.3f}s, the committed clip is {len(a) / rate_a:.3f}s. Don't render anything; tell Luke.")
    worst = int(np.abs(a - b).max())
    if worst > 4:
        sys.exit(f"NOT the same voice: {phrase!r} differs from the committed clip by up to {worst} (allowed 4). Don't render anything; tell Luke.")
    print(f"Same voice: {phrase!r} matches the committed clip ({len(a) / rate_a:.3f}s, samples within {worst}).")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    p.add_argument("--only", nargs="*", help="render just these ids")
    p.add_argument("--all", action="store_true", help="render every clip again")
    p.add_argument("--selftest", action="store_true", help="prove this setup is Annie's voice: render a committed clip in memory and compare (writes nothing)")
    args = p.parse_args()
    if not (args.model / "voice_styles" / f"{STYLE}.json").exists():
        sys.exit(f"No Supertonic 3 model at {args.model} (see the docstring).")

    import numpy as np
    ref = load_reference()
    todo, overrides = jobs()
    if args.selftest:
        return selftest(args, ref, todo, overrides, np)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"clips": {}}
    manifest["model"] = {
        "name": "Supertone/supertonic-3",
        "revision": (args.model / "REVISION").read_text().strip() if (args.model / "REVISION").exists() else "unknown",
        "style": STYLE, "speed": SPEED, "rate": ref.RATE, "peak": 0.68,
        "processing": "render() and encode() from reference/annie-timer/tools/render-countdown.py",
    }
    wanted = set(args.only or todo.keys())
    unknown = wanted - set(todo)
    if unknown:
        sys.exit(f"Unknown ids: {', '.join(sorted(unknown))}")

    OUT.mkdir(parents=True, exist_ok=True)
    tts, style = load_model(args.model)
    for cid in sorted(wanted):
        phrase, names = todo[cid]
        seed = overrides.get(cid, {}).get("seed", seed_for(phrase))
        entry = manifest["clips"].get(cid)
        if entry and not args.all and not args.only and entry.get("phrase") == phrase and entry.get("seed") == seed and (OUT / entry["file"]).exists():
            continue
        np.random.seed(seed)
        sound = ref.render(tts, style, phrase, SPEED)
        if not .20 * ref.RATE < len(sound) < 3.5 * ref.RATE:
            raise ValueError(f"{phrase}: unexpected duration {len(sound) / ref.RATE:.2f}s")
        data = base64.b64decode(ref.encode(sound))
        file = f"{cid}.wav"
        (OUT / file).write_bytes(data)
        clip = {"file": file, "phrase": phrase, "seed": seed, "sha256": hashlib.sha256(data).hexdigest(),
                "durationSec": round(len(sound) / ref.RATE, 3)}
        if names:
            clip["names"] = names
        manifest["clips"][cid] = clip
        print(f"{cid}: {phrase} {clip['durationSec']}s (seed {seed})", flush=True)

    # Drop entries for clips the app no longer has (their files stay until removed by hand).
    manifest["clips"] = {k: v for k, v in sorted(manifest["clips"].items()) if k in todo}
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{len(manifest['clips'])} clips in {MANIFEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
