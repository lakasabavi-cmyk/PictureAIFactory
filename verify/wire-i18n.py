#!/usr/bin/env python3
"""Nối i18n vào code: bọc chuỗi tiếng Việt trong từ điển bằng tr()/tf().

- Renderer (src/): bỏ qua file dữ liệu (editTools/styles/topics/
  collageLayouts/sizes/fullbody/format) — chuỗi ở đó giữ nguyên,
  điểm hiển thị mới bọc tr().
- Main (electron/main/): bỏ qua translate.ts + expressions.ts
  (nội dung prompt/từ điển cho agent, không phải chữ giao diện).
- Bỏ qua: chuỗi trong so sánh (===, includes, case...), khóa object,
  import, và chuỗi ở cấp module (báo cáo riêng để xử lý tay).
Chạy: python3 verify/wire-i18n.py [--dry]
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DRY = "--dry" in sys.argv

# Từ điển khóa đọc thẳng từ NGON-NGU-SONG-NGU.md (nguồn sự thật)
def _unesc(x):
    x = x.replace("\\|", "|").replace("\\_", "_").replace("\\~", "~")
        return re.sub(r"\\{2,}", r"\\", x)

KEYS = set()
for _line in open(os.path.join(ROOT, "NGON-NGU-SONG-NGU.md"), encoding="utf-8"):
    if _line.startswith("| ") and not _line.startswith("| #"):
        _cells = [c.strip() for c in _line.strip().strip("|").split("|")]
        if len(_cells) >= 2 and _cells[0].isdigit():
            KEYS.add(" ".join(_unesc(_cells[1]).split()))

RENDERER_SKIP = {
    "src/lib/i18n.ts",
    "src/lib/i18n-data.ts",
    "src/lib/editTools.ts",
    "src/lib/styles.ts",
    "src/lib/topics.ts",
    "src/lib/collageLayouts.ts",
    "src/lib/sizes.ts",
    "src/lib/fullbody.ts",
    "src/lib/format.ts",
}
MAIN_SKIP = {
    "electron/main/i18n.ts",
    "electron/main/i18n-data.ts",
    "electron/main/translate.ts",
    "electron/main/edit/expressions.ts",
    "electron/main/settings.ts",
}


def scan_literals(src):
    """Trả [(start, end, quote, inner_raw, exprs)] cho mọi literal chuỗi."""
    out = []
    i = 0
    n = len(src)
    while i < n:
        c = src[i]
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            j = src.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "*":
            j = src.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if c in "'\"":
            j = i + 1
            while j < n:
                if src[j] == "\\":
                    j += 2
                    continue
                if src[j] == c:
                    break
                if src[j] == "\n":
                    break
                j += 1
            out.append((i, j + 1, c, src[i + 1 : j], []))
            i = j + 1
            continue
        if c == "`":
            j = i + 1
            exprs = []
            parts = []
            cur = []
            ok = True
            while j < n:
                if src[j] == "\\":
                    cur.append(src[j : j + 2])
                    j += 2
                    continue
                if src[j] == "`":
                    break
                if src[j] == "$" and j + 1 < n and src[j + 1] == "{":
                    parts.append("".join(cur))
                    cur = []
                    depth = 1
                    k = j + 2
                    expr_start = k
                    while k < n and depth > 0:
                        if src[k] == "{":
                            depth += 1
                        elif src[k] == "}":
                            depth -= 1
                            if depth == 0:
                                break
                        k += 1
                    if depth != 0:
                        ok = False
                        break
                    exprs.append(src[expr_start:k])
                    j = k + 1
                    continue
                cur.append(src[j])
                j += 1
            if ok and j < n:
                parts.append("".join(cur))
                inner = ""
                for idx, p in enumerate(parts):
                    inner += p
                    if idx < len(exprs):
                        inner += "{%d}" % idx
                out.append((i, j + 1, "`", inner, exprs))
                i = j + 1
                continue
            i += 1
            continue
        i += 1
    return out


def brace_depth_at(src, pos):
    depth = 0
    i = 0
    # bỏ qua chuỗi/comment đơn giản bằng cách dùng lại scan: đếm { } ngoài literal
    lits = scan_literals(src[:pos]) if pos > 0 else []
    spans = [(a, b) for a, b, *_ in lits]
    si = 0
    while i < pos:
        if si < len(spans) and i == spans[si][0]:
            i = spans[si][1]
            si += 1
            continue
        c = src[i]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
        i += 1
    return depth


GUARD_BEFORE = ("===", "!==", "==", "!=", "case ", "includes(", "startsWith(", "endsWith(", "indexOf(", ".get(", ".has(", "from ", "import(", "tr(", "tf(", "useState(")
GUARD_AFTER = ("===", "!==", "==", "!=")


def esc(s):
    s = " ".join(s.split())
    return s.replace("\\", "\\\\").replace("'", "\\'")


def module_const_spans(src):
    spans = []
    depth = 0
    start = None
    pos = 0
    for line in src.split("\n"):
        stripped = line.lstrip()
        if depth == 0 and start is None and (stripped.startswith("const ") or stripped.startswith("export const ") or stripped.startswith("let ") or stripped.startswith("export let ")):
            # chỉ const dữ liệu (object/array literal), không phải arrow function
            rest = stripped.split("=", 1)[1].lstrip() if "=" in stripped else ""
            if rest.startswith("{") or rest.startswith("[") or rest.startswith("new Map") or rest.startswith("new Set"):
                start = pos
        # đếm ngoặc ngoài chuỗi (xấp xỉ: bỏ nội dung trong nháy đơn giản)
        code = re.sub(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`(?:\\.|[^`\\])*`", "''", line)
        depth += code.count("{") + code.count("[") - code.count("}") - code.count("]")
        if start is not None and depth <= 0 and (";" in code or code.rstrip().endswith("}") or code.rstrip().endswith("]")):
            spans.append((start, pos + len(line)))
            start = None
            depth = 0
        pos += len(line) + 1
    if start is not None:
        spans.append((start, len(src)))
    return spans


def process_file(path, rel, is_main):
    src = open(path, encoding="utf-8").read()
    mc_spans = module_const_spans(src)
    lits = scan_literals(src)
    edits = []  # (start, end, replacement)
    skipped = []
    used_tr = used_tf = False
    for start, end, quote, inner, exprs in lits:
        text = inner.replace("\\n", " ").replace("\\'", "'").replace('\\"', '"')
        text = " ".join(text.split())
        if text not in KEYS:
            continue
        before = src[max(0, start - 40) : start]
        after = src[end : end + 12]
        bstrip = before.rstrip()
        if any(bstrip.endswith(g) for g in GUARD_BEFORE):
            skipped.append((rel, text[:50], "so sánh/import"))
            continue
        if any(after.lstrip().startswith(g) for g in GUARD_AFTER):
            skipped.append((rel, text[:50], "so sánh sau"))
            continue
        if after.lstrip().startswith(":") and (bstrip.endswith("{") or bstrip.endswith(",")):
            skipped.append((rel, text[:50], "khóa object"))
            continue
        if brace_depth_at(src, start) == 0 or any(a <= start < b for a, b in mc_spans):
            skipped.append((rel, text[:50], "cấp module"))
            continue
        if exprs:
            args = ", ".join(e.strip() for e in exprs)
            repl = f"tf('{esc(text)}', {args})"
            used_tf = True
        else:
            repl = f"tr('{esc(text)}')"
            used_tr = True
        # JSX attribute: attr="..." -> attr={tr('...')}
        if quote == '"' and re.search(r"[\w-]+=$", bstrip):
            repl = "{" + repl + "}"
        edits.append((start, end, repl))
    # JSX text
    if rel.endswith(".tsx"):
        for m in re.finditer(r">([^<>{}]+)<", src):
            raw = m.group(1)
            text = " ".join(raw.split())
            if text not in KEYS:
                continue
            lead = raw[: len(raw) - len(raw.lstrip())]
            trail = raw[len(raw.rstrip()) :]
            repl = f">{lead}{{tr('{esc(text)}')}}{trail}<"
            edits.append((m.start(), m.end(), repl))
            used_tr = True
    if not edits:
        return 0, skipped
    edits.sort(key=lambda e: e[0], reverse=True)
    new = src
    for a, b, r in edits:
        new = new[:a] + r + new[b:]
    # import
    if is_main:
        imp_path = "./i18n" if rel.count("/") == 2 else "../i18n"
    else:
        d = os.path.dirname(rel)
        imp_path = os.path.relpath("src/lib/i18n", d).replace(os.sep, "/")
        if not imp_path.startswith("."):
            imp_path = "./" + imp_path
    names = []
    if used_tr:
        names.append("tr")
    if used_tf:
        names.append("tf")
    existing = re.search(r"import \{([^}]*)\} from '[^']*i18n'", new)
    if existing:
        have = [x.strip() for x in existing.group(1).split(",") if x.strip()]
        merged = sorted(set(have) | set(names))
        new = new[: existing.start()] + f"import {{ {', '.join(merged)} }} from '{imp_path}'" + new[existing.end() :]
    else:
        imp = f"import {{ {', '.join(names)} }} from '{imp_path}'\n"
        # chèn sau import cuối cùng ở đầu file
        last = None
        for m in re.finditer(r"^import .*?from '[^']*'\n", new, flags=re.M):
            last = m
        if last:
            new = new[: last.end()] + imp + new[last.end() :]
        else:
            new = imp + new
    if not DRY:
        open(path, "w", encoding="utf-8").write(new)
    return len(edits), skipped


def main():
    total = 0
    all_skipped = []
    for base, skip, is_main in (("src", RENDERER_SKIP, False), ("electron", MAIN_SKIP, True)):
        for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, base)):
            dirnames[:] = [d for d in dirnames if d != "node_modules"]
            for fn in sorted(filenames):
                if not fn.endswith((".ts", ".tsx")):
                    continue
                path = os.path.join(dirpath, fn)
                rel = os.path.relpath(path, ROOT)
                if rel in skip:
                    continue
                n, skipped = process_file(path, rel, is_main)
                if n:
                    print(f"{rel}: {n} chỗ")
                    total += n
                all_skipped.extend(skipped)
    print(f"\nTổng {total} chỗ đã bọc. Bỏ qua {len(all_skipped)}:")
    for rel, text, why in all_skipped:
        print(f"  [{why}] {rel}: {text}")


if __name__ == "__main__":
    main()
