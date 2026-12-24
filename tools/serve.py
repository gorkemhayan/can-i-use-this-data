import functools
import http.server
from pathlib import Path


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".wasm": "application/wasm"}


docs = Path(__file__).parent.parent / "docs"
server = http.server.ThreadingHTTPServer(("127.0.0.1", 8000), functools.partial(Handler, directory=docs))
print("open http://127.0.0.1:8000 and press Ctrl+C to stop")
try:
    server.serve_forever()
except KeyboardInterrupt:
    server.server_close()
