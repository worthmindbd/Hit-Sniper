"""Local test server: routes by Host header (127.0.0.N -> tests/site/sN) and logs POSTs.

Run manually:  uv run python tests/serve.py 8765 submissions.log
"""
import http.server
import json
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).parent / "site"


def make_handler(log: Path):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def translate_path(self, path):
            host = self.headers.get("Host", "127.0.0.1").split(":")[0]
            n = int(host.rsplit(".", 1)[-1] or 1)
            if n >= 6:  # 127.0.0.6+ = slow copies of site 1 (for watching the live view)
                time.sleep(1.5)
                n = 1
            self.directory = str(ROOT / f"s{n}")
            return super().translate_path(path)

        def do_POST(self):
            body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
            with log.open("a") as f:
                f.write(json.dumps({"host": self.headers.get("Host"), "path": self.path, "body": body}) + "\n")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":true}')

        def log_message(self, *a):
            pass

    return Handler


def start(port: int, log: Path) -> http.server.ThreadingHTTPServer:
    server = http.server.ThreadingHTTPServer(("0.0.0.0", port), make_handler(log))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    log = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("submissions.log")
    http.server.ThreadingHTTPServer(("0.0.0.0", port), make_handler(log)).serve_forever()
