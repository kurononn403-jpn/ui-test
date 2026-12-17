#!/usr/bin/env python3
"""assets/sounds/flash/ にある音声ファイルの一覧を list.json に書き出す。

使い方:  python3 tools/update_sound_list.py
"""
import json
from pathlib import Path

EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".aac", ".webm"}
folder = Path(__file__).resolve().parent.parent / "assets" / "sounds" / "flash"
folder.mkdir(parents=True, exist_ok=True)
files = sorted(p.name for p in folder.iterdir() if p.is_file() and p.suffix.lower() in EXTS)
(folder / "list.json").write_text(json.dumps(files, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(files)} 件を list.json に書き出しました: {files}")
