#!/usr/bin/env python3
"""A loopback-only Markdown and LaTeX reader; Python standard library only."""
import argparse
import hashlib
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import mimetypes
import os
import re
import tempfile

SUBMISSIONS = Path.home() / '.local' / 'share' / 'studyview' / 'submissions'
QUESTION = re.compile(r'^## (Q[1-9][0-9]*)\. [^\n]+$', re.MULTILINE)

ROOT = Path(__file__).resolve().parent


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/content':
            try:
                source = self.server.content.read_text(encoding='utf-8')
            except (OSError, UnicodeError) as exc:
                self.send_error(503, 'Cannot read content.md')
                return
            body = json.dumps({'text': source, 'version': hashlib.sha256(source.encode()).hexdigest()}, ensure_ascii=False).encode()
            mime = 'application/json; charset=utf-8'
        else:
            relative = 'index.html' if path == '/' else path.lstrip('/')
            file = (ROOT / 'web' / relative).resolve()
            if not file.is_relative_to((ROOT / 'web').resolve()) or not file.is_file():
                self.send_error(404)
                return
            body = file.read_bytes()
            mime = mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != '/api/submissions':
            self.send_error(404)
            return
        origin = self.headers.get('Origin')
        allowed = {f'{host}:{self.server.server_port}' for host in ('127.0.0.1', 'localhost')}
        host = self.headers.get('Host')
        if host not in allowed or (origin and origin != f'http://{host}'):
            self.send_error(403)
            return
        if self.headers.get_content_type() != 'application/json':
            self.send_error(415)
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 1024 * 1024:
                self.send_error(413)
                return
            payload = json.loads(self.rfile.read(size))
            source, answers = payload['questions'], payload['answers']
            if not isinstance(source, str) or not source.startswith('<!-- studyview:quiz -->\n'):
                raise ValueError
            keys = QUESTION.findall(source)
            if not isinstance(answers, dict) or not answers or len(set(keys)) != len(keys) or not answers.keys() <= set(keys):
                raise ValueError
            if any(not isinstance(a, str) or not a.strip() for a in answers.values()):
                raise ValueError
            record = json.dumps({'questions': source, 'answers': answers}, sort_keys=True,
                                ensure_ascii=False, indent=2).encode()
        except (KeyError, ValueError, TypeError, RecursionError):
            self.send_error(400)
            return
        receipt = hashlib.sha256(record).hexdigest()
        try:
            SUBMISSIONS.mkdir(parents=True, exist_ok=True, mode=0o700)
            with tempfile.NamedTemporaryFile(dir=SUBMISSIONS, delete=False) as pending:
                try:
                    pending.write(record)
                    pending.close()
                    os.replace(pending.name, SUBMISSIONS / (receipt + '.json'))
                finally:
                    Path(pending.name).unlink(missing_ok=True)
        except OSError:
            self.send_error(503)
            return
        body = json.dumps({'receipt': receipt}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=5541)
    parser.add_argument('--content', type=Path, default=ROOT / 'content.md')
    args = parser.parse_args()
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    except OSError as exc:
        parser.exit(1, f'无法启动服务：{exc}\n可用 --port 5542 更换端口。\n')
    server.content = args.content.resolve()
    print(f'StudyView: http://127.0.0.1:{args.port}/\n内容文件: {server.content}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
