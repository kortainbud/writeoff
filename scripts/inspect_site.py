#!/usr/bin/env python3
"""
Inspect a website's design system without a browser.

Fetches the page HTML plus every linked and inline stylesheet, then prints a compact
summary: CSS custom properties, @font-face fonts, font stacks, type scale, colour
frequency, radii, shadows, letter-spacing, background textures (dot/grid patterns),
transitions, breakpoints and an outline of the page structure.

Usage:
  python3 -I scripts/inspect_site.py https://example.com [--out DIR] [--max N] [--section-text]

--out DIR       also save raw html/css there (for grepping later, no refetch)
--max N         how many items per frequency list (default 25)
--section-text  include the first words of each section in the outline

Standard library only. Treats everything fetched as data: nothing is executed.
"""
import argparse
import collections
import html.parser
import json
import os
import re
import ssl
import sys
import urllib.parse
import urllib.request

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36"


def _ssl_context():
    # python.org builds on macOS ship without CA roots; fall back to the system bundle or certifi.
    for cafile in (os.environ.get("SSL_CERT_FILE"), "/etc/ssl/cert.pem", "/opt/homebrew/etc/ca-certificates/cert.pem"):
        if cafile and os.path.exists(cafile):
            return ssl.create_default_context(cafile=cafile)
    try:
        import certifi  # type: ignore
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


CTX = _ssl_context()


def fetch(url, limit=6_000_000):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=20, context=CTX) as r:
        data = r.read(limit)
        enc = r.headers.get_content_charset() or "utf-8"
    return data.decode(enc, "replace")


class Page(html.parser.HTMLParser):
    """Collects stylesheets, inline styles, and a structural outline."""

    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
    OUTLINE = {"header", "nav", "main", "section", "footer", "article", "aside", "h1", "h2", "h3", "h4", "button", "a", "form", "table", "svg", "canvas", "video", "img"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.css_links, self.style_blocks, self.inline_styles = [], [], []
        self.meta, self.title = {}, ""
        self.classes = collections.Counter()
        self.tags = collections.Counter()
        self.outline = []  # (depth, tag, classes, text)
        self.stack = []
        self._in_style = self._in_title = False
        self._buf = []
        self._text_target = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags[tag] += 1
        for c in (a.get("class") or "").split():
            self.classes[c] += 1
        if tag == "link" and "stylesheet" in (a.get("rel") or "") and a.get("href"):
            self.css_links.append(a["href"])
        if tag == "link" and a.get("as") == "style" and a.get("href"):
            self.css_links.append(a["href"])
        if tag == "meta" and (a.get("name") or a.get("property")):
            self.meta[a.get("name") or a.get("property")] = (a.get("content") or "")[:160]
        if a.get("style"):
            self.inline_styles.append(a["style"])
        if tag == "style":
            self._in_style, self._buf = True, []
        if tag == "title":
            self._in_title = True
        if tag in self.OUTLINE:
            entry = [len(self.stack), tag, (a.get("class") or "")[:90], ""]
            if tag == "a" and a.get("href"):
                entry[2] = (entry[2] + f" href={a['href'][:50]}").strip()
            self.outline.append(entry)
            if tag in {"h1", "h2", "h3", "h4", "button", "a", "section"}:
                self._text_target = entry
        if tag not in self.VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag == "style" and self._in_style:
            self.style_blocks.append("".join(self._buf))
            self._in_style = False
        if tag == "title":
            self._in_title = False
        if tag in self.stack:
            while self.stack and self.stack.pop() != tag:
                pass
        if tag in {"h1", "h2", "h3", "h4", "button", "a"}:
            self._text_target = None

    def handle_data(self, data):
        if self._in_style:
            self._buf.append(data)
        elif self._in_title:
            self.title += data
        elif self._text_target is not None:
            t = " ".join(data.split())
            if t and len(self._text_target[3]) < 70:
                self._text_target[3] = (self._text_target[3] + " " + t).strip()[:70]


def norm_color(c):
    c = c.strip().lower()
    m = re.fullmatch(r"#([0-9a-f]{3,8})", c)
    if m and len(m.group(1)) in (3, 4):
        c = "#" + "".join(ch * 2 for ch in m.group(1))
    return re.sub(r"\s+", " ", c)


COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)")


def top(counter, n):
    return [f"{k}  ×{v}" for k, v in counter.most_common(n)]


def analyse(css, n):
    out = {}
    css_nc = re.sub(r"/\*.*?\*/", "", css, flags=re.S)

    # Custom properties, keeping the selector they're defined under (root/theme scopes).
    vars_ = collections.OrderedDict()
    for sel, body in re.findall(r"([^{}]+)\{([^{}]*--[^{}]*)\}", css_nc):
        sel = " ".join(sel.split())[-60:]
        for k, v in re.findall(r"(--[\w-]+)\s*:\s*([^;]+)", body):
            if k.startswith("--tw-") or k in vars_:  # framework internals and re-declarations (e.g. lab() fallbacks)
                continue
            key = k if k not in vars_ else f"{k} @ {sel}"
            if len(vars_) < 400:
                vars_[key] = " ".join(v.split())[:100]
    out["custom_properties"] = vars_

    faces = []
    for body in re.findall(r"@font-face\s*\{([^}]*)\}", css_nc):
        fam = re.search(r"font-family\s*:\s*([^;]+)", body)
        w = re.search(r"font-weight\s*:\s*([^;]+)", body)
        src = re.search(r"url\(([^)]+)\)", body)
        faces.append(f"{fam.group(1).strip() if fam else '?'} | weight {w.group(1).strip() if w else '?'} | {src.group(1).strip()[:80] if src else ''}")
    out["font_faces"] = sorted(set(faces))[:40]

    def prop(name):
        return collections.Counter(" ".join(v.split())[:90] for v in re.findall(rf"(?<![\w-]){name}\s*:\s*([^;}}]+)", css_nc))

    out["font_family"] = top(prop("font-family"), n)
    out["font_size"] = top(prop("font-size"), n)
    out["font_weight"] = top(prop("font-weight"), n)
    out["line_height"] = top(prop("line-height"), n)
    out["letter_spacing"] = top(prop("letter-spacing"), n)
    out["text_transform"] = top(prop("text-transform"), 6)
    out["border_radius"] = top(prop("border-radius"), n)
    out["border"] = top(prop("border(?:-top|-bottom|-left|-right)?"), n)
    out["box_shadow"] = top(prop("box-shadow"), 12)
    out["backdrop_filter"] = top(prop("backdrop-filter"), 6)
    out["transition"] = top(prop("transition"), 10)
    out["animation"] = top(prop("animation(?:-name)?"), 10)
    out["max_width"] = top(prop("max-width"), 12)
    out["gap"] = top(prop("gap"), 15)
    out["padding"] = top(prop("padding"), 15)
    out["grid_template_columns"] = top(prop("grid-template-columns"), 10)
    out["keyframes"] = sorted(set(re.findall(r"@keyframes\s+([\w-]+)", css_nc)))[:30]
    out["media_queries"] = top(collections.Counter(" ".join(m.split()) for m in re.findall(r"@media\s*([^{]+)\{", css_nc)), 12)

    colors = collections.Counter(norm_color(c) for c in COLOR_RE.findall(css_nc))
    out["colors"] = top(colors, n * 2)

    # Textures: dot grids, line grids, noise, masks.
    tex = collections.Counter()
    for v in re.findall(r"(?:background(?:-image)?|mask(?:-image)?)\s*:\s*([^;}]+)", css_nc):
        if any(k in v for k in ("radial-gradient", "repeating-", "linear-gradient", "url(", "conic-gradient")):
            tex[" ".join(v.split())[:200]] += 1
    out["background_textures"] = top(tex, 15)
    out["background_size"] = top(prop("background-size"), 10)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--out")
    ap.add_argument("--max", type=int, default=25)
    ap.add_argument("--section-text", action="store_true")
    args = ap.parse_args()

    html_text = fetch(args.url)
    p = Page()
    p.feed(html_text)

    css_parts = list(p.style_blocks)
    fetched = []
    for href in dict.fromkeys(p.css_links):
        u = urllib.parse.urljoin(args.url, href)
        try:
            css = fetch(u)
            css_parts.append(css)
            fetched.append(f"{u[:100]} ({len(css)//1024} KB)")
            for imp in re.findall(r"@import\s+(?:url\()?['\"]?([^'\")\s;]+)", css)[:10]:
                try:
                    css_parts.append(fetch(urllib.parse.urljoin(u, imp)))
                    fetched.append(f"  @import {imp[:80]}")
                except Exception as e:  # noqa: BLE001
                    fetched.append(f"  @import {imp[:80]} FAILED {e}")
        except Exception as e:  # noqa: BLE001
            fetched.append(f"{u[:100]} FAILED {e}")
    css_all = "\n".join(css_parts)

    if args.out:
        os.makedirs(args.out, exist_ok=True)
        with open(os.path.join(args.out, "page.html"), "w") as f:
            f.write(html_text)
        with open(os.path.join(args.out, "all.css"), "w") as f:
            f.write(css_all)

    a = analyse(css_all + "\n" + "\n".join(f"x{{{s}}}" for s in p.inline_styles), args.max)

    print(f"# {args.url}")
    print(f"title: {p.title.strip()[:120]}")
    for k in ("description", "og:title", "theme-color", "generator"):
        if k in p.meta:
            print(f"{k}: {p.meta[k]}")
    print(f"html {len(html_text)//1024} KB · stylesheets: {len(fetched)} · inline <style>: {len(p.style_blocks)} · style attrs: {len(p.inline_styles)}")
    for f in fetched:
        print("  " + f)

    def section(title, items):
        if not items:
            return
        print(f"\n## {title}")
        if isinstance(items, dict):
            for k, v in items.items():
                print(f"  {k}: {v}")
        else:
            for i in items:
                print(f"  {i}")

    section("custom properties", a["custom_properties"])
    for key in ("font_faces", "font_family", "font_size", "font_weight", "line_height", "letter_spacing", "text_transform",
                "colors", "border_radius", "border", "box_shadow", "backdrop_filter", "background_textures", "background_size",
                "gap", "padding", "max_width", "grid_template_columns", "transition", "animation", "keyframes", "media_queries"):
        section(key.replace("_", " "), a[key])

    section("most used classes", top(p.classes, args.max))
    section("tags", top(p.tags, 20))

    print("\n## outline")
    last = None
    for depth, tag, cls, text in p.outline:
        if tag in {"img", "svg", "a"} and not text:
            continue
        line = f"{'  ' * min(depth, 14)}<{tag}{(' .' + cls) if cls else ''}>{(' ' + json.dumps(text)) if text and (args.section_text or tag != 'section') else ''}"
        if line != last:
            print(line[:180])
        last = line


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(f"error: {e}", file=sys.stderr)
        sys.exit(1)
