import http.server
import urllib.request
import urllib.error
import ssl
import os
import sys

_ssl_ctx = ssl.create_default_context()
_ssl_ctx.check_hostname = False
_ssl_ctx.verify_mode = ssl.CERT_NONE

PORT = 3000
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        # Proxy requests to /proxy-s3?url=...
        if self.path.startswith('/proxy-s3?url='):
            from urllib.parse import unquote, urlparse, parse_qs
            query = parse_qs(urlparse(self.path).query)
            target_url = query.get('url', [''])[0]
            if not target_url:
                self.send_error(400, 'Missing url param')
                return
            try:
                req = urllib.request.Request(target_url)
                with urllib.request.urlopen(req, timeout=30, context=_ssl_ctx) as resp:
                    data = resp.read()
                    self.send_response(200)
                    ct = resp.headers.get('Content-Type', 'application/octet-stream')
                    self.send_header('Content-Type', ct)
                    self.send_header('Content-Length', len(data))
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.end_headers()
                    self.wfile.write(data)
            except Exception as e:
                self.send_error(502, str(e))
            return
        
        return super().do_GET()

print(f"Serving on http://localhost:{PORT} with S3 proxy at /proxy-s3?url=...")
http.server.HTTPServer(('', PORT), ProxyHandler).serve_forever()
