"""Loopback-only UI fixture server with portable JS MIME (Windows registry varies)."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=8743)
parser.add_argument('--directory', default='frontend')
parser.add_argument('--backend', choices=['offline','php'], default='offline')
args = parser.parse_args()


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js':'text/javascript', '.css':'text/css'}

    def do_GET(self):
        if args.backend == 'php' and self.path.split('?')[0] == '/demo/js/config.js':
            body = b"window.TOOJIBEE_CONFIG={apiBase:'/api/v1',backend:'php'};"
            self.send_response(200)
            self.send_header('Content-Type','text/javascript')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def log_message(self, *args):
        pass


ThreadingHTTPServer(('127.0.0.1', args.port), partial(Handler, directory=args.directory)).serve_forever()
