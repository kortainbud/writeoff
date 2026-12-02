#!/usr/bin/env python3
"""
Condense a saved page's outerHTML into a readable tree, one file per top-level section.

Keeps tag names, class lists and short text; drops <script>/<style>/<noscript>, SVG
internals, data/aria noise and long attribute values. Output is what you need to
rebuild a layout (structure + Tailwind classes) at a fraction of the HTML's size.

Usage:
  python3 -I scripts/html_sections.py page.html OUTDIR [--root-selector main] [--text 90]

Writes OUTDIR/00-<tag>-<hint>.txt per child of <body> (and per child of the first
<main> found), plus OUTDIR/index.txt listing them with sizes.
"""
import argparse
import html.parser
import os
import re

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
DROP = {"script", "style", "noscript", "template", "link", "meta"}
KEEP_ATTRS = ("class", "href", "src", "alt", "type", "role", "aria-label", "style", "id", "data-state", "open", "width", "height")


class Node:
    __slots__ = ("tag", "attrs", "children", "text")

    def __init__(self, tag, attrs):
        self.tag, self.attrs, self.children, self.text = tag, attrs, [], []


class TreeBuilder(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", {})
        self.stack = [self.root]
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if self.skip:
            if tag not in VOID:
                self.skip += 1
            return
        if tag in DROP:
            if tag not in VOID:
                self.skip = 1
            return
        n = Node(tag, dict(attrs))
        self.stack[-1].children.append(n)
        if tag not in VOID:
            self.stack.append(n)

    def handle_startendtag(self, tag, attrs):
        if not self.skip and tag not in DROP:
            self.stack[-1].children.append(Node(tag, dict(attrs)))

    def handle_endtag(self, tag):
        if self.skip:
            self.skip -= 1
            return
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if not self.skip:
            t = " ".join(data.split())
            if t:
                self.stack[-1].children.append(t)


def fmt_attrs(n, maxlen):
    out = []
    for k in KEEP_ATTRS:
        v = n.attrs.get(k)
        if v is None:
            continue
        v = " ".join(str(v).split())
        if k in ("src", "href") and len(v) > 70:
            v = v[:70] + "…"
        if k == "style" and len(v) > 160:
            v = v[:160] + "…"
        out.append(f'{k}="{v}"' if v != "" else k)
    return (" " + " ".join(out)) if out else ""


def render(n, depth, lines, text_max):
    ind = "  " * depth
    if isinstance(n, str):
        lines.append(f"{ind}{n[:text_max]}{'…' if len(n) > text_max else ''}")
        return
    if n.tag == "svg":
        lines.append(f"{ind}<svg{fmt_attrs(n, 0)} …/>")
        return
    kids = n.children
    # Inline short text-only elements on one line.
    if kids and all(isinstance(k, str) for k in kids):
        t = " ".join(kids)
        lines.append(f"{ind}<{n.tag}{fmt_attrs(n, 0)}>{t[:text_max]}{'…' if len(t) > text_max else ''}</{n.tag}>")
        return
    if not kids:
        lines.append(f"{ind}<{n.tag}{fmt_attrs(n, 0)}/>")
        return
    lines.append(f"{ind}<{n.tag}{fmt_attrs(n, 0)}>")
    for k in kids:
        render(k, depth + 1, lines, text_max)
    lines.append(f"{ind}</{n.tag}>")


def first(n, tag):
    if isinstance(n, str):
        return None
    if n.tag == tag:
        return n
    for k in n.children:
        r = first(k, tag)
        if r:
            return r
    return None


def hint(n):
    if isinstance(n, str):
        return "text"
    for t in ("h1", "h2", "h3"):
        h = first(n, t)
        if h:
            words = []
            def walk(x):
                if isinstance(x, str):
                    words.append(x)
                else:
                    for c in x.children:
                        walk(c)
            walk(h)
            s = re.sub(r"[^a-z0-9]+", "-", " ".join(words).lower()).strip("-")
            if s:
                return s[:40]
    cls = (n.attrs.get("class") or "").split()
    return re.sub(r"[^a-z0-9]+", "-", (cls[0] if cls else n.tag).lower())[:30] or n.tag


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("html")
    ap.add_argument("outdir")
    ap.add_argument("--text", type=int, default=90)
    a = ap.parse_args()
    b = TreeBuilder()
    with open(a.html, encoding="utf-8", errors="replace") as f:
        b.feed(f.read())
    body = first(b.root, "body") or b.root
    main_el = first(body, "main")

    sections = []
    for k in body.children:
        if isinstance(k, str):
            continue
        if main_el is not None and first(k, "main") is main_el and k is not main_el:
            # descend into the wrapper that holds <main>
            sections.append(("wrapper-open", Node(k.tag, k.attrs)))
            for kk in main_el.children:
                if not isinstance(kk, str):
                    sections.append(("main", kk))
            continue
        if k is main_el:
            for kk in main_el.children:
                if not isinstance(kk, str):
                    sections.append(("main", kk))
            continue
        sections.append(("body", k))

    os.makedirs(a.outdir, exist_ok=True)
    index = []
    for i, (where, n) in enumerate(sections):
        lines = []
        if where == "main" and i and sections[i - 1][0] != "main":
            lines.append(f"<!-- inside <main{fmt_attrs(main_el, 0)}> -->")
        render(n, 0, lines, a.text)
        name = f"{i:02d}-{n.tag}-{hint(n)}.txt"
        with open(os.path.join(a.outdir, name), "w") as f:
            f.write("\n".join(lines) + "\n")
        index.append(f"{name}  {sum(len(l) for l in lines)//1024} KB  {len(lines)} lines  ({where})")
    with open(os.path.join(a.outdir, "index.txt"), "w") as f:
        f.write(f"main: <main{fmt_attrs(main_el, 0) if main_el else ''}>\n" + "\n".join(index) + "\n")
    print(open(os.path.join(a.outdir, "index.txt")).read())


if __name__ == "__main__":
    main()
