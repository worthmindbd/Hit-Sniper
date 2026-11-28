"""Local test server: routes by Host header (127.0.0.N -> tests/site/sN) and logs POSTs to submissions.log."""
import http.server, json, sys
from pathlib import Path
ROOT = Path(__file__).parent / "site"
LOG = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("submissions.log")

class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        host = self.headers.get("Host", "127.0.0.1").split(":")[0]
        site = ROOT / f"s{host.rsplit('.', 1)[-1]}"
        self.directory = str(site)
        return super().translate_path(path)
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        with LOG.open("a") as f:
            f.write(json.dumps({"host": self.headers.get("Host"), "path": self.path, "body": body}) + "\n")
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(b'{"ok":true}')
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(("0.0.0.0", int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
