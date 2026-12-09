#!/usr/bin/env python3
"""Scaffold a draft page, or list it on its index.

    python3 _draft/new.py math <slug> "<Title>"
    python3 _draft/new.py writing <slug> "<Title>" [--date YYYY-MM-DD]
    python3 _draft/new.py list math <slug> "<Entry text>" [--year YYYY]
    python3 _draft/new.py list writing <slug> "<Title>" [--date YYYY-MM-DD]

`math` and `writing` copy _draft/templates/<kind>/ to math/<slug>/ or
writing/<slug>/ and fill in the title, slug and date. They refuse to touch a
directory that already exists.

`list` adds (or updates) the page's entry: math.html gets
"(YYYY) <Entry text> <a href="/math/<slug>/"><slug></a>" at the top of the
first list; writing/index.html gets "<date> — <Title>" in date order, the
same line format the /writing/ editor writes. Writing pages are made without
index.md, so writing/regenerate.sh and the pandoc editor leave them alone.
"""

import datetime
import html
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES = os.path.join(ROOT, "_draft", "templates")
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def die(msg):
    print(f"new.py: {msg}", file=sys.stderr)
    sys.exit(1)


def opt(args, name, default):
    if name in args:
        k = args.index(name)
        val = args[k + 1]
        del args[k : k + 2]
        return val
    return default


def scaffold(kind, slug, title, date):
    dest = os.path.join(ROOT, kind, slug)
    if os.path.exists(dest):
        die(f"{os.path.relpath(dest, ROOT)} already exists")
    shutil.copytree(os.path.join(TEMPLATES, kind), dest)
    subs = {
        "__TITLE__": html.escape(title, quote=True),
        "__SLUG__": slug,
        "__DATE__": date,
    }
    for name in os.listdir(dest):
        path = os.path.join(dest, name)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        for k, v in subs.items():
            text = text.replace(k, v)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
    print(f"created {os.path.relpath(dest, ROOT)}/: {', '.join(sorted(os.listdir(dest)))}")


def list_math(slug, text, year):
    path = os.path.join(ROOT, "math.html")
    with open(path, encoding="utf-8") as f:
        page = f.read()
    href = f'href="/math/{slug}/"'
    if href in page:
        print(f"math.html already links /math/{slug}/")
        return
    entry = (
        "                <li>\n"
        f"                    ({year}) {html.escape(text, quote=False)}\n"
        f'                    <a {href}>{slug}</a>\n'
        "                </li>\n"
    )
    m = re.search(r"<main>\s*<h1>.*?</h1>\s*<ul>\n", page, re.S)
    if not m:
        die("couldn't find the first list in math.html")
    page = page[: m.end()] + entry + page[m.end() :]
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)
    print(f"listed /math/{slug}/ at the top of math.html")


def list_writing(slug, title, date):
    path = os.path.join(ROOT, "writing", "index.html")
    with open(path, encoding="utf-8") as f:
        lines = f.read().split("\n")
    entry = f'        <li>{date} &mdash; <a href="./{slug}/">{html.escape(title, quote=False)}</a></li>'
    href = f'href="./{slug}/"'
    for i, line in enumerate(lines):
        if href in line:
            lines[i] = entry
            break
    else:
        dated = [
            (i, m.group(1))
            for i, line in enumerate(lines)
            if (m := re.search(r"<li>(\d{4}-\d{2}-\d{2}) &mdash;", line))
        ]
        older = [i for i, d in dated if d <= date]
        if older:
            pos = older[0]
        elif dated:
            pos = dated[-1][0] + 1
        else:
            pos = next(i for i, line in enumerate(lines) if "<ul>" in line) + 1
        lines.insert(pos, entry)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"listed ./{slug}/ in writing/index.html")


def main():
    args = sys.argv[1:]
    today = datetime.date.today()
    date = opt(args, "--date", today.isoformat())
    year = opt(args, "--year", str(today.year))
    if len(args) >= 3 and args[0] == "list":
        kind, slug, text = args[1], args[2], " ".join(args[3:])
        if not SLUG_RE.match(slug) or not text:
            die(__doc__)
        if kind == "math":
            list_math(slug, text, year)
        elif kind == "writing":
            list_writing(slug, text, date)
        else:
            die(__doc__)
        return
    if len(args) < 3 or args[0] not in ("math", "writing"):
        die(__doc__)
    kind, slug, title = args[0], args[1], " ".join(args[2:])
    if not SLUG_RE.match(slug):
        die(f"slug must be lowercase-with-hyphens, got {slug!r}")
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", date):
        die("--date must be YYYY-MM-DD")
    scaffold(kind, slug, title, date)


if __name__ == "__main__":
    main()
