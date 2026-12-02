#!/usr/bin/env python3
"""Kiểm tra ngôn ngữ: mọi chuỗi tiếng Việt hiển thị phải có trong
NGON-NGU-SONG-NGU.md, và mọi khóa tr()/tf() trong code phải khớp MD.

Chạy: python3 verify/check-i18n.py  (thoát 1 nếu có chuỗi thiếu)
Loại trừ file nội dung cho agent/dữ liệu hạt giống (không phải chữ
giao diện): translate.ts, expressions.ts, styles.ts (mô tả style cho
agent), settings.ts (seed), i18n-data.ts (tự sinh).
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "verify"))
from wire_i18n_lib import scan_literals, has_vi  # noqa: E402

EXCLUDE = {
    "electron/main/translate.ts",
    "electron/main/edit/expressions.ts",
    "electron/main/settings.ts",
    "electron/main/i18n-data.ts",
    "electron/main/i18n.ts",
    "src/lib/styles.ts",
    "src/lib/i18n-data.ts",
    "src/lib/i18n.ts",
}
# Chuỗi không dấu vẫn là chữ giao diện (extractor theo dấu bỏ sót)
NO_DIACRITIC_OK = {"Xong"}


def unesc(x):
    x = x.replace("\\|", "|").replace("\\_", "_").replace("\\~", "~")
    return re.sub(r"\\{2,}", r"\\", x)


def md_keys():
    keys = set()
    for line in open(os.path.join(ROOT, "NGON-NGU-SONG-NGU.md"), encoding="utf-8"):
        if line.startswith("| ") and not line.startswith("| #"):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) >= 2 and cells[0].isdigit():
                keys.add(" ".join(unesc(cells[1]).split()))
    return keys


def js_unescape(inner):
    out = []
    i = 0
    while i < len(inner):
        c = inner[i]
        if c == "\\" and i + 1 < len(inner):
            n = inner[i + 1]
            out.append(" " if n == "n" else n)
            i += 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


def code_strings():
    out = []
    for base in ("src", "electron"):
        for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, base)):
            dirnames[:] = [d for d in dirnames if d != "node_modules"]
            for fn in sorted(filenames):
                if not fn.endswith((".ts", ".tsx")):
                    continue
                path = os.path.join(dirpath, fn)
                rel = os.path.relpath(path, ROOT)
                if rel in EXCLUDE:
                    continue
                src = open(path, encoding="utf-8").read()
                for start, _end, _q, inner, _exprs in scan_literals(src):
                    text = js_unescape(inner)
                    text = " ".join(text.split())
                    if has_vi(text) or text in NO_DIACRITIC_OK:
                        line = src.count("\n", 0, start) + 1
                        out.append((rel, line, text))
                if fn.endswith(".tsx"):
                    for m in re.finditer(r">([^<>{}]+)<", src):
                        text = " ".join(m.group(1).split())
                        if any(j in text for j in ("const ", "useState", "//", "=>", "function")) or len(text) > 400:
                            continue
                        if has_vi(text) or text in NO_DIACRITIC_OK:
                            line = src.count("\n", 0, m.start()) + 1
                            out.append((rel, line, text))
    return out


def main():
    keys = md_keys()
    missing = []
    seen = set()
    for rel, line, text in code_strings():
        if text in keys or text in seen:
            continue
        seen.add(text)
        missing.append((rel, line, text[:80]))
    bad_keys = []
    for base in ("src", "electron"):
        for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, base)):
            dirnames[:] = [d for d in dirnames if d != "node_modules"]
            for fn in filenames:
                if not fn.endswith((".ts", ".tsx")) or "i18n" in fn:
                    continue
                path = os.path.join(dirpath, fn)
                src = open(path, encoding="utf-8").read()
                for m in re.finditer(r"\bt[rf]\('((?:\\.|[^'\\])*)'", src):
                    k = m.group(1).replace("\\'", "'").replace("\\\\", "\\")
                    if k not in keys:
                        bad_keys.append((os.path.relpath(path, ROOT), k[:80]))
    print(f"MD có {len(keys)} khóa. Chuỗi trong code thiếu trong MD: {len(missing)}")
    for f, ln, t in missing:
        print(f"  THIẾU {f}:{ln}: {t}")
    print(f"Khóa tr()/tf() không khớp MD: {len(bad_keys)}")
    for f, t in bad_keys:
        print(f"  SAI KHÓA {f}: {t}")
    if missing or bad_keys:
        sys.exit(1)
    print("OK — ngôn ngữ khớp toàn bộ.")


if __name__ == "__main__":
    main()
