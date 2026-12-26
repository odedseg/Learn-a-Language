"""Local server for development: python tools/serve.py [port]"""
import http.server, functools, pathlib, sys
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()
root = str(pathlib.Path(__file__).resolve().parent.parent)
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
print(f'http://localhost:{port}', flush=True)
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
