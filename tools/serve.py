#!/usr/bin/env python3
"""Serve the website locally, with /api/* forwarded to the production API.

On localhost the web app (app/js/api.js) calls /api, because production CORS only allows GitHub Pages.

    python3 tools/serve.py [port]      # then open http://localhost:8000/
"""
import http.server
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://savory-scores-api.lm.r.appspot.com"
FORWARDED_HEADERS = ("Accept-Language", "Content-Type")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/"):
            self.proxy()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            self.proxy()
        else:
            self.send_error(405)

    def proxy(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else None
        headers = {name: self.headers[name] for name in FORWARDED_HEADERS if self.headers.get(name)}
        request = urllib.request.Request(API + self.path[len("/api"):], data=body, headers=headers, method=self.command)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                status, data, content_type = response.status, response.read(), response.headers.get("Content-Type")
        except urllib.error.HTTPError as error:
            status, data, content_type = error.code, error.read(), error.headers.get("Content-Type")
        except urllib.error.URLError as error:
            self.send_error(502, str(error.reason))
            return
        self.send_response(status)
        self.send_header("Content-Type", content_type or "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"Serving {ROOT} at http://localhost:{port}/ (API via /api)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
