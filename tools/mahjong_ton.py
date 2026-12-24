#!/usr/bin/env python3
"""Nimmt die Mandarin-Aussprache fuer die Mahjong-Seite auf.

Liest die Woerter aus js/mahjong-ton.js, spricht sie mit der offenen
KI-Stimme Kokoro (v1.1-zh, Apache-2.0, ueber sherpa-onnx) und legt sie als
assets/mahjong/ton/<nnn>.mp3 ab. Neue Woerter: hinten an die Liste in
js/mahjong-ton.js anhaengen und das Skript laufen lassen.

    pip install sherpa-onnx numpy
    # Modell: https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2
    python tools/mahjong_ton.py /pfad/zu/kokoro-multi-lang-v1_1

Braucht ffmpeg im PATH.
"""
import json
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np
import sherpa_onnx

ROOT = Path(__file__).resolve().parent.parent
SPRECHER = 3        # zf_001, weibliche Mandarin-Stimme
TEMPO = 0.9


def main(modell: str):
    d = modell.rstrip("/") + "/"
    cfg = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
                model=d + "model.onnx", voices=d + "voices.bin", tokens=d + "tokens.txt",
                data_dir=d + "espeak-ng-data", dict_dir=d + "dict",
                lexicon=d + "lexicon-us-en.txt," + d + "lexicon-zh.txt"),
            num_threads=4),
        rule_fsts=d + "phone-zh.fst," + d + "date-zh.fst," + d + "number-zh.fst",
        max_num_sentences=1)
    tts = sherpa_onnx.OfflineTts(cfg)
    text = (ROOT / "js" / "mahjong-ton.js").read_text(encoding="utf-8")
    woerter = json.loads(re.search(r"window\.MahjongTon = (\[.*\]);", text).group(1))
    ziel = ROOT / "assets" / "mahjong" / "ton"
    ziel.mkdir(parents=True, exist_ok=True)
    for i, wort in enumerate(woerter):
        a = tts.generate(wort, sid=SPRECHER, speed=TEMPO)
        pcm = (np.clip(np.array(a.samples), -1, 1) * 32767).astype("<i2")
        with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
            with wave.open(tmp.name, "wb") as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(a.sample_rate)
                f.writeframes(pcm.tobytes())
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-af",
                            "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
                            "silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.05",
                            "-ac", "1", "-ar", "24000", "-b:a", "48k", str(ziel / ("%03d.mp3" % i))], check=True)
        print(i, wort)


if __name__ == "__main__":
    main(sys.argv[1])
