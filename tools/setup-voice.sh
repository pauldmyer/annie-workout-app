#!/usr/bin/env bash
# Sets up Annie's timer voice in this workspace, then proves it's her voice (the exercise-voice skill).
#
#   bash tools/setup-voice.sh "<folder with the model>"   # first time: copy the model in from there
#   bash tools/setup-voice.sh                             # already copied: check and self-test only
#
# The model (Supertonic 3, about 380 MB) can't be downloaded here; it lives in Paul's Annie App folder
# (voice-model/supertonic-3), reached through the Claude desktop app. Its files must match
# tools/voice-model.sha256 exactly; the Python packages are pinned in tools/voice-requirements.txt.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="$PWD"
DIR="$HOME/.cache/annie-voice"
MODEL="${ANNIE_VOICE_MODEL:-$DIR/supertonic-3}"

if [ -n "${1:-}" ]; then
  mkdir -p "$MODEL"
  cp -R "$1"/. "$MODEL"/
fi
if ! (cd "$MODEL" 2>/dev/null && sha256sum --quiet -c "$REPO/tools/voice-model.sha256"); then
  echo "The voice model at $MODEL is missing, incomplete or not the approved one. Copy Annie App/voice-model/supertonic-3 in (see the exercise-voice skill), or tell Luke."
  exit 1
fi
echo "Model files: the approved ones."
[ -x "$DIR/venv/bin/python" ] || python3 -m venv "$DIR/venv"
"$DIR/venv/bin/pip" install --quiet --disable-pip-version-check -r tools/voice-requirements.txt
"$DIR/venv/bin/python" tools/render-names.py --selftest
