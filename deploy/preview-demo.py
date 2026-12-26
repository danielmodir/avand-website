"""Loopback-only source preview with public-data proxies. No auth or private APIs."""
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from apps.calendar_data.public_widgets import market, weather


class Preview(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Weather query strings contain location: do not log them.
        if "/preview-data/" not in self.path:
            super().log_message(fmt, *args)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/demo/js/config.js":
            raw = (ROOT / "frontend/demo/js/config.js").read_bytes() + b"\nwindow.TOOJIBEE_CONFIG.publicDataBase='/preview-data';\n"
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        if url.path in ("/preview-data/public/market", "/preview-data/public/weather"):
            try:
                query = parse_qs(url.query)
                data = market() if url.path.endswith("/market") else weather(query.get("lat", [None])[0], query.get("lon", [None])[0], preview=True)
                status = 200
            except ValueError:
                data, status = {"error": "public_data_unavailable"}, 503
            raw = json.dumps(data).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        super().do_GET()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8743
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(Preview, directory=str(ROOT / "frontend")))
    print(f"http://127.0.0.1:{port}/demo/", flush=True)
    server.serve_forever()
