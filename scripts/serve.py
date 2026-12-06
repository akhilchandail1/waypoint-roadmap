"""Local site server with caching off, so edits show on a normal reload. Usage: python3 scripts/serve.py"""
import functools
import http.server
import pathlib


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


site = pathlib.Path(__file__).resolve().parent.parent / "site"
handler = functools.partial(NoCache, directory=str(site))
http.server.ThreadingHTTPServer(("127.0.0.1", 8000), handler).serve_forever()
