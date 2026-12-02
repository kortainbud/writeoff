#!/usr/bin/env python3
"""
Port selected rules from a site's compiled CSS into a standalone stylesheet.

Keeps top-level rules, @media/@container/@supports blocks and @keyframes whose text matches
--match (regex), filters wrapper blocks down to matching inner rules, resolves lightningcss's
light/dark custom-property trick to one scheme, and renames class prefixes.

Usage:
  python3 -I scripts/port_css.py all.css out.css --match 'lc-|HowItWorks-module' \
      --scheme dark --rename 'HowItWorks-module__kVjbza__=hiw-'
"""
import argparse
import re


def blocks(css):
    """Yield (prelude, body) for each top-level block, with brace matching."""
    i, n = 0, len(css)
    while i < n:
        j = css.find("{", i)
        if j < 0:
            return
        prelude = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == "{":
                depth += 1
            elif css[k] == "}":
                depth -= 1
            k += 1
        yield prelude, css[j + 1 : k - 1]
        i = k


def resolve_scheme(text, scheme):
    pat = re.compile(r"var\(--lightningcss-light,\s*((?:[^()]|\([^()]*(?:\([^()]*\))*[^()]*\))*)\)\s*var\(--lightningcss-dark,\s*((?:[^()]|\([^()]*(?:\([^()]*\))*[^()]*\))*)\)")
    prev = None
    while prev != text:
        prev = text
        text = pat.sub(lambda m: (m.group(2) if scheme == "dark" else m.group(1)).strip(), text)
    return text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("css")
    ap.add_argument("out")
    ap.add_argument("--match", required=True)
    ap.add_argument("--scheme", choices=["dark", "light"], default="dark")
    ap.add_argument("--rename", action="append", default=[])
    ap.add_argument("--replace", action="append", default=[], help="literal 'old=>new' replacements")
    a = ap.parse_args()
    rx = re.compile(a.match)
    css = re.sub(r"/\*.*?\*/", "", open(a.css).read(), flags=re.S)
    out = []

    def walk(text, depth=0):
        kept = []
        for prelude, body in blocks(text):
            if prelude.startswith("@keyframes"):
                if rx.search(prelude):
                    kept.append(f"{prelude}{{{body}}}")
            elif prelude.startswith(("@media", "@container", "@supports", "@layer")):
                inner = walk(body, depth + 1)
                if inner:
                    kept.append(f"{prelude}{{\n" + "\n".join(inner) + "\n}")
            elif rx.search(prelude):
                kept.append(f"{prelude}{{{body}}}")
        return kept

    out = walk(css)
    text = "\n".join(out)
    text = resolve_scheme(text, a.scheme)
    for r in a.rename:
        old, new = r.split("=", 1)
        text = text.replace(old, new)
    for r in a.replace:
        old, new = r.split("=>", 1)
        text = text.replace(old, new)
    with open(a.out, "w") as f:
        f.write(f"/* Ported by scripts/port_css.py (scheme: {a.scheme}). */\n" + text + "\n")
    print(f"{len(out)} blocks, {len(text)//1024} KB -> {a.out}")


if __name__ == "__main__":
    main()
