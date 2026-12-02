#!/usr/bin/env python3
"""Trích mọi chuỗi tiếng Việt hiển thị cho người dùng trong app.

Quét src/ + electron/ (bỏ verify/, node_modules): literal chuỗi
('...', "...", `...`) và text JSX có dấu tiếng Việt. Bỏ comment.
Xuất JSON: [{vi, file, line, group, count}] — vi đã thay ${...}
bằng {0},{1}... cho template literal.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VI_CHARS = set(
    "àáâãèéêìíòóôõùúýăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ"
    "ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂÂĐÊÔƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ"
)


def has_vi(s: str) -> bool:
    return any(c in VI_CHARS for c in s)


def group_of(rel: str, is_log: bool) -> str:
    if is_log:
        return "7. Nhật ký (log)"
    if rel.startswith("electron/"):
        return "6. Hệ thống (main process)"
    if rel == "src/App.tsx":
        return "1. Header & điều hướng"
    if rel == "src/pages/Workshop.tsx":
        return "2. Xưởng tạo ảnh"
    if rel.startswith("src/pages/EditTab") or rel.startswith("src/components/edit") or rel == "src/lib/editTools.ts":
        return "3. Xưởng chỉnh sửa"
    if rel == "src/pages/Settings.tsx":
        return "4. Cài đặt"
    return "5. Chung (renderer)"


def strip_comments(src: str) -> str:
    # Bỏ /* */ và // nhưng giữ nguyên độ dài dòng (thay bằng khoảng trắng)
    # để số dòng không lệch. Không xử lý // trong chuỗi (hiếm, chấp nhận).
    def blank(m):
        return "".join("\n" if c == "\n" else " " for c in m.group(0))

    src = re.sub(r"/\*.*?\*/", blank, src, flags=re.S)
    lines = []
    for line in src.split("\n"):
        # cắt // khi không nằm trong dấu nháy đơn giản: tìm // ngoài chuỗi
        in_s = in_d = in_t = False
        cut = len(line)
        i = 0
        while i < len(line) - 1:
            c = line[i]
            if c == "'" and not in_d and not in_t:
                in_s = not in_s
            elif c == '"' and not in_s and not in_t:
                in_d = not in_d
            elif c == "`" and not in_s and not in_d:
                in_t = not in_t
            elif c == "/" and line[i + 1] == "/" and not in_s and not in_d and not in_t:
                cut = i
                break
            i += 1
        lines.append(line[:cut])
    return "\n".join(lines)


STR_RE = re.compile(
    r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`(?:\\.|[^`\\])*`", re.S
)
JSX_TEXT_RE = re.compile(r">([^<>{}]+)<")


def normalize_template(s: str) -> str:
    n = [0]

    def repl(_m):
        v = "{%d}" % n[0]
        n[0] += 1
        return v

    return re.sub(r"\$\{[^}]*\}", repl, s)


def extract(root=None):
    global ROOT
    if root: ROOT = root
    found = {}
    order = []
    for base in ("src", "electron"):
        for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, base)):
            dirnames[:] = [d for d in dirnames if d != "node_modules"]
            for fn in sorted(filenames):
                if not fn.endswith((".ts", ".tsx")):
                    continue
                path = os.path.join(dirpath, fn)
                rel = os.path.relpath(path, ROOT)
                if rel == "src/lib/i18n.ts":
                    continue
                raw = open(path, encoding="utf-8").read()
                src = strip_comments(raw)
                line_starts = [0]
                for i, c in enumerate(src):
                    if c == "\n":
                        line_starts.append(i + 1)

                def line_of(pos):
                    lo, hi = 0, len(line_starts) - 1
                    while lo < hi:
                        mid = (lo + hi + 1) // 2
                        if line_starts[mid] <= pos:
                            lo = mid
                        else:
                            hi = mid - 1
                    return lo + 1

                def add(text, pos, is_log=False):
                    text = text.strip()
                    if not text or not has_vi(text):
                        return
                    if len(text) < 2:
                        return
                    if text in found:
                        found[text]["count"] += 1
                        return
                    found[text] = {
                        "vi": text,
                        "file": rel,
                        "line": line_of(pos),
                        "group": group_of(rel, is_log),
                        "count": 1,
                    }
                    order.append(text)

                for m in STR_RE.finditer(src):
                    lit = m.group(0)
                    inner = lit[1:-1]
                    if lit.startswith("`"):
                        inner = normalize_template(inner)
                    inner = inner.replace("\\n", " ").replace("\\'", "'").replace('\\"', '"')
                    before = src[max(0, m.start() - 12) : m.start()]
                    is_log = bool(re.search(r"\blog\s*\([^)]*$", before)) or "log(" in before
                    add(inner, m.start(), is_log=is_log)
                if fn.endswith(".tsx"):
                    for m in JSX_TEXT_RE.finditer(src):
                        add(m.group(1), m.start())
    items = [found[t] for t in order]
    items.sort(key=lambda x: (x["group"], x["file"], x["line"]))
    return items


def main() -> None:
    items = extract()
    out = os.path.join(ROOT, "verify", "strings-extracted.json")
    json.dump(items, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    from collections import Counter

    c = Counter(i["group"] for i in items)
    print(f"Tổng chuỗi duy nhất: {len(items)}")
    for g in sorted(c):
        print(f"  {g}: {c[g]}")


if __name__ == "__main__":
    main()
