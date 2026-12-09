#!/usr/bin/env python3
"""Local server for editing the copy of draft pages in place.

    python3 _draft/draft.py [port]          # default 8765
    python3 _draft/draft.py --open math/homotopy

Serves the repo as static files on 127.0.0.1 and accepts

    POST /__draft/save   {"path": "/math/homotopy/", "blocks": {"intro": "<p>…</p>"}}

which rewrites the matching regions of <path>/index.html:

    <!--copy:intro--><div class="copy" data-copy="intro" …>HERE</div><!--/copy:intro-->

Only the inner HTML between the element's tags changes; the element and its
attributes (placeholder hints included) stay as written. Saving the block
"title" also updates the page's <title> and og/twitter titles.

Only pages under math/ and writing/ that already contain copy markers can be
written. The first save to a page in a session leaves a backup at
index.html~ (gitignored by *~).
"""

import html as html_lib
import http.server
import json
import os
import re
import sys
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDITABLE = ("math", "writing")
ID_RE = re.compile(r"^[a-z0-9-]+$")
FORBIDDEN = re.compile(r"<\s*(script|style|iframe|object|embed)|\son\w+\s*=|javascript:", re.I)
backed_up = set()


def region(block_id):
    i = re.escape(block_id)
    return re.compile(
        rf"(<!--copy:{i}-->\s*<(\w+)\b[^>]*>)(.*?)(</\2>\s*<!--/copy:{i}-->)", re.S
    )


def page_file(url_path):
    """Map /math/homotopy/ (or …/index.html) to its file, or None."""
    rel = url_path.split("?", 1)[0].strip("/")
    if rel.endswith("index.html"):
        rel = rel[: -len("index.html")].strip("/")
    parts = rel.split("/")
    if not rel or parts[0] not in EDITABLE or any(p in ("", ".", "..") or p.startswith("_") for p in parts):
        return None
    path = os.path.realpath(os.path.join(ROOT, *parts, "index.html"))
    if not path.startswith(os.path.join(ROOT, parts[0]) + os.sep) or not os.path.isfile(path):
        return None
    return path


def sync_title(html, inner):
    text = html_lib.unescape(re.sub(r"<[^>]+>", "", inner)).strip() or "Untitled"
    esc = html_lib.escape(text, quote=False)
    html = re.sub(r"<title>.*?</title>", lambda m: f"<title>{esc}</title>", html, count=1, flags=re.S)
    attr = html_lib.escape(text, quote=True)
    for prop in ('property="og:title"', 'name="twitter:title"'):
        html = re.sub(
            rf'(<meta {prop} content=")[^"]*(")', lambda m: m.group(1) + attr + m.group(2), html, count=1
        )
    return html


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def reply(self, status, obj):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/__draft/save":
            return self.reply(404, {"error": "not found"})
        # only pages served by this server may save: no DNS rebinding, no
        # cross-site posts from other tabs
        port = self.server.server_address[1]
        ok = {f"127.0.0.1:{port}", f"localhost:{port}"}
        origin = self.headers.get("Origin", "")
        if self.headers.get("Host", "") not in ok or (origin and origin.split("://", 1)[-1] not in ok):
            return self.reply(403, {"error": "forbidden"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n > 2_000_000:
                raise ValueError("too large")
            req = json.loads(self.rfile.read(n))
            blocks = req["blocks"]
            assert isinstance(blocks, dict)
        except Exception as e:
            return self.reply(400, {"error": f"bad request: {e}"})
        page = page_file(str(req.get("path", "")))
        if not page:
            return self.reply(400, {"error": "not an editable page (math/… or writing/… with an index.html)"})

        with open(page, encoding="utf-8") as f:
            html = f.read()
        if "<!--copy:" not in html:
            return self.reply(400, {"error": "page has no copy blocks"})
        if page not in backed_up:
            with open(page + "~", "w", encoding="utf-8") as f:
                f.write(html)
            backed_up.add(page)

        saved, missing = [], []
        for block_id, inner in blocks.items():
            if not ID_RE.match(block_id) or not isinstance(inner, str):
                return self.reply(400, {"error": f"bad block {block_id!r}"})
            if FORBIDDEN.search(inner):
                return self.reply(400, {"error": f"block {block_id} contains scripting"})
            rx = region(block_id)
            if not rx.search(html):
                missing.append(block_id)
                continue
            html = rx.sub(lambda m: m.group(1) + inner + m.group(4), html, count=1)
            saved.append(block_id)
        if "title" in saved:
            html = sync_title(html, blocks["title"])

        tmp = page + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(html)
        os.replace(tmp, page)
        sys.stderr.write(f"saved {os.path.relpath(page, ROOT)}: {', '.join(saved) or '-'}\n")
        self.reply(200, {"saved": saved, "missing": missing})

    def log_message(self, fmt, *args):
        pass


def main():
    args = sys.argv[1:]
    open_page = None
    if "--open" in args:
        k = args.index("--open")
        open_page = args[k + 1].strip("/")
        del args[k : k + 2]
    port = int(args[0]) if args else int(os.environ.get("PORT", "8765"))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    base = f"http://127.0.0.1:{port}"
    print(f"draft server on {base}  (add ?edit to a math/ or writing/ page URL)", flush=True)
    if open_page:
        url = f"{base}/{open_page}/?edit"
        print(f"editing {url}", flush=True)
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
