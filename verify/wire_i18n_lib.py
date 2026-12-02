import re

VI_CHARS = set(
    "àáâãèéêìíòóôõùúýăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ"
    "ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂÂĐÊÔƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ"
)


def has_vi(s):
    return any(c in VI_CHARS for c in s)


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


