from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
class Preview(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split('?')[0] in ('/', '/index.html'):
            self.send_response(302)
            self.send_header('Location', '/dist/')
            self.end_headers()
        else:
            super().do_GET()
ThreadingHTTPServer(('127.0.0.1', 5181), Preview).serve_forever()
