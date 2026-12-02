#!/usr/bin/env python3
"""Sinh từ điển i18n từ NGON-NGU-SONG-NGU.md (nguồn sự thật duy nhất).

Đọc các bảng song ngữ, tách:
- Nhóm 1–5  -> src/lib/i18n-data.ts      (renderer)
- Nhóm 6–7  -> electron/main/i18n-data.ts (main process)
Dòng có Ghi chú chứa "GIỮ VI" bị loại khỏi từ điển (giữ tiếng Việt).
Chạy: python3 verify/md-to-i18n.py [--check]
  --check: chỉ kiểm tra file MD hợp lệ (đủ placeholder, không trùng khóa).
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MD = os.path.join(ROOT, "NGON-NGU-SONG-NGU.md")


def parse_md():
    rows = []
    group = ""
    for line in open(MD, encoding="utf-8"):
        line = line.rstrip("\n")
        m = re.match(r"^## (\d+\..*?) \(\d+ chuỗi\)", line)
        if m:
            group = m.group(1)
            continue
        if not line.startswith("| ") or line.startswith("| #"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 4 or not cells[0].isdigit():
            continue
        def unesc(x):
            x = x.replace("\\|", "|").replace("\\_", "_").replace("\\~", "~")
            return re.sub(r"\\{2,}", r"\\", x)

        vi = " ".join(unesc(cells[1]).split())
        en = " ".join(unesc(cells[2]).split())
        note = cells[4] if len(cells) > 4 else ""
        rows.append({"vi": vi, "en": en, "group": group, "note": note})
    return rows


def placeholders(s):
    return sorted(re.findall(r"\{\d+\}", s))


def main():
    rows = parse_md()
    errors = []
    seen = {}
    for r in rows:
        if r["vi"] in seen and seen[r["vi"]] != r["en"]:
            errors.append(f"Khóa trùng khác bản dịch: {r['vi'][:60]}")
        seen[r["vi"]] = r["en"]
        if placeholders(r["vi"]) != placeholders(r["en"]):
            errors.append(
                f"Placeholder lệch: {r['vi'][:50]} -> {r['en'][:50]}"
            )
        if not r["en"]:
            errors.append(f"Thiếu bản dịch: {r['vi'][:60]}")
    print(f"Đọc {len(rows)} dòng từ NGON-NGU-SONG-NGU.md")
    if errors:
        print(f"{len(errors)} lỗi:")
        for e in errors[:20]:
            print(" -", e)
        sys.exit(1)
    print("Kiểm tra hợp lệ: placeholder khớp, không trùng khóa, đủ bản dịch.")
    if "--check" in sys.argv:
        return

    def ts_dict(pairs, header):
        lines = [header, "export const EN: Record<string, string> = {"]
        for vi, en in pairs:
            lines.append(
                f"  {json.dumps(vi, ensure_ascii=False)}: {json.dumps(en, ensure_ascii=False)},"
            )
        lines.append("}")
        lines.append("")
        return "\n".join(lines)

    def corpus(base):
        txt = []
        for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, base)):
            dirnames[:] = [d for d in dirnames if d != "node_modules"]
            for fn in filenames:
                if fn.endswith((".ts", ".tsx")) and "i18n" not in fn:
                    txt.append(open(os.path.join(dirpath, fn), encoding="utf-8").read())
        return "\n".join(txt)

    src_txt = corpus("src")
    main_txt = corpus("electron")
    renderer = [
        (r["vi"], r["en"])
        for r in rows
        if "GIỮ VI" not in r["note"] and (r["vi"] in src_txt or not r["group"].startswith(("6.", "7.")))
    ]
    mainp = [
        (r["vi"], r["en"])
        for r in rows
        if "GIỮ VI" not in r["note"] and (r["vi"] in main_txt or r["group"].startswith(("6.", "7.")))
    ]
    header = (
        "// TỰ SINH từ NGON-NGU-SONG-NGU.md bằng verify/md-to-i18n.py —\n"
        "// đừng sửa tay file này; sửa file MD rồi chạy lại script.\n"
    )
    open(os.path.join(ROOT, "src/lib/i18n-data.ts"), "w", encoding="utf-8").write(
        ts_dict(renderer, header)
    )
    open(os.path.join(ROOT, "electron/main/i18n-data.ts"), "w", encoding="utf-8").write(
        ts_dict(mainp, header)
    )
    print(f"Đã sinh: renderer {len(renderer)} chuỗi, main {len(mainp)} chuỗi.")


if __name__ == "__main__":
    main()
