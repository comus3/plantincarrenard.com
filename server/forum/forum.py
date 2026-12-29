#!/usr/bin/env python3
"""Message board of plantincarrenard.com.

Two public calls, both JSON:
  GET  /api/forum   the visible messages, the limits, and a token to post with
  POST /api/forum   {"name": ..., "text": ..., "token": ..., "hp": ""}

A message is plain text and nothing else. It is reduced to a fixed set of
characters before it is stored, and the site draws it on a canvas, so nothing a
visitor types is ever interpreted by a browser.

The same file is the moderation tool:  forum.py list | rm ID | approve ID |
ban ID | unban HASH | hold on|off | say NAME TEXT

Standard library only.
"""
import argparse
import hashlib
import ipaddress
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import unicodedata
from collections import deque
from contextlib import closing
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DATA = os.environ.get('FORUM_DATA', '/data')
ORIGINS = [o.strip() for o in os.environ.get(
    'FORUM_ORIGINS', 'https://plantincarrenard.com,https://www.plantincarrenard.com').split(',') if o.strip()]

NAME_MAX, TEXT_MAX, TEXT_MIN = 16, 240, 2
BODY_MAX = 2048                 # bytes accepted in a POST
SHOWN = 100                     # messages returned
TOKEN_MIN, TOKEN_MAX = 3, 6 * 3600   # a token is valid from 3 s to 6 h after it was given
GAP = 20                        # seconds between two messages of one visitor
PER_HOUR, PER_DAY = 6, 15       # per visitor
ALL_PER_DAY = 200               # everybody together
BUSY_HOUR = 30                  # more than this in an hour: new messages wait to be read by the owner
KEEP_WHO = 30 * 86400           # the author mark of a message is erased after this
PATH = '/api/forum'

# ---------------------------------------------------------------- text

# what a message may contain: printable ASCII, Latin-1 letters and signs, and three extras
ALLOWED = set(chr(c) for c in range(0x20, 0x7F)) | set(chr(c) for c in range(0xA1, 0x100)) | set('œŒ€')
ALLOWED.discard('\u00ad')       # soft hyphen: invisible
ALLOWED -= set('<>')            # never needed, and it keeps a message harmless wherever it is shown one day
SWAP = {
    '\u2019': "'", '\u2018': "'", '\u201a': "'", '\u2032': "'", '\u201c': '"', '\u201d': '"', '\u201e': '"',
    '\u2026': '...', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u00a0': ' ', '\u202f': ' ', '\u2009': ' ',
    '\t': ' ', '\n': ' ', '\r': ' ',
}
NAME_OK = re.compile(r"[A-Za-z0-9 _.\-\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u00ff]")
LINK = re.compile(
    r"(https?:|www\.|://|\b[\w-]+\.(?:com|net|org|ru|cn|xyz|top|info|biz|fr|be|co|ly|gg|tk|shop|site|online|app|dev|uk|de|nl|eu|us|tv|cc|ws|ai|ch|it|club|live)\b(?![a-z])|\b[\w-]+\.[a-z]{2,6}/)",
    re.I)
DIGITS = re.compile(r"(?:\d[\s.\-/]?){9,}")      # phone numbers and the like
FLOOD = re.compile(r"(.)\1{11,}")
RESERVED = ('admin', 'moderat', 'comus', 'plantin', 'carrenard', 'webmaster')      # anywhere in the name
RESERVED_EXACT = {'come', 'root', 'system', 'systeme', 'owner', 'pc', 'pci', 'mod'}  # the whole name
DATE = re.compile(r'\b\d{4}-\d\d-\d\d\b|\b\d\d:\d\d\b')
LEET = str.maketrans('01345789@$!', 'oieasthgasi')


def clean(value, limit):
    """Reduce anything to one line of allowed characters."""
    if not isinstance(value, str):
        return ''
    value = unicodedata.normalize('NFC', value[:limit * 8])
    out = []
    for ch in value:
        ch = SWAP.get(ch, ch)
        out.extend(c for c in ch if c in ALLOWED)
    return re.sub(r' {2,}', ' ', ''.join(out)).strip()[:limit].strip()


def fold(text, leet=True):
    """Lower case, no accents, and digits read as letters if asked: what a filter compares."""
    text = unicodedata.normalize('NFKD', text.lower())
    text = ''.join(c for c in text if not unicodedata.combining(c))
    return text.translate(LEET) if leet else text


def load_blocklist():
    words, anywhere = set(), []
    try:
        with open(os.path.join(DATA, 'blocklist.txt'), encoding='utf-8') as f:
            for line in f:
                line = fold(line.strip())
                if not line or line.startswith('#'):
                    continue
                if line.startswith('*'):
                    anywhere.append(re.sub(r'[^a-z]', '', line))
                else:
                    words.add(line)
    except OSError:
        pass
    return words, [a for a in anywhere if a]


def blocked(text, blocklist):
    words, anywhere = blocklist
    f = fold(text)
    # read both ways: "m3rde" with digits as letters, "merde!" with them as they are
    tokens = re.findall(r'[a-z]+', f) + re.findall(r'[a-z]+', fold(text, False))
    if any(t in words or t.rstrip('s') in words or t.rstrip('e') in words for t in tokens):
        return True
    squashed = re.sub(r'[^a-z]', '', f)
    return any(a in squashed for a in anywhere)


def check(name, text, blocklist, owner=False):
    """Returns (name, text, None) or (None, None, reason)."""
    text = clean(text, TEXT_MAX)
    raw_name = clean(name, NAME_MAX * 2)
    name = ''.join(c for c in raw_name if NAME_OK.fullmatch(c))
    name = re.sub(r' {2,}', ' ', name).strip()[:NAME_MAX].strip() or 'anon'
    if len(text) < TEXT_MIN:
        return None, None, 'empty'
    if not owner:
        key = re.sub(r'[^a-z]', '', fold(name))
        if key in RESERVED_EXACT or any(r in key for r in RESERVED):
            return None, None, 'name'
        if LINK.search(text) or LINK.search(name):
            return None, None, 'links'
        if DIGITS.search(DATE.sub('', text)):
            return None, None, 'numbers'
        if FLOOD.search(text) or (len(text) >= 6 and len(set(text.lower())) < 2):
            return None, None, 'flood'
        if blocked(text, blocklist) or blocked(name, blocklist):
            return None, None, 'words'
    return name, text, None

# ---------------------------------------------------------------- storage


def db():
    con = sqlite3.connect(os.path.join(DATA, 'forum.db'), timeout=2)
    con.execute('PRAGMA journal_mode=WAL')
    return con


def init():
    os.makedirs(DATA, exist_ok=True)
    with closing(db()) as con, con:
        con.execute('CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL,'
                    ' name TEXT NOT NULL, text TEXT NOT NULL, visible INTEGER NOT NULL DEFAULT 1, who TEXT NOT NULL DEFAULT "")')
        con.execute('CREATE TABLE IF NOT EXISTS bans (who TEXT PRIMARY KEY, ts INTEGER NOT NULL)')
        con.execute('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)')


def meta(con, key, default=''):
    row = con.execute('SELECT v FROM meta WHERE k = ?', (key,)).fetchone()
    return row[0] if row else default


def key_file():
    """A key that never leaves the data folder: visitors are remembered as a keyed hash, never as an address."""
    path = os.path.join(DATA, 'key')
    try:
        with open(path, 'rb') as f:
            k = f.read()
        if len(k) >= 32:
            return k
        sys.exit('the key file is damaged; restore it or delete it (deleting it voids the bans)')
    except FileNotFoundError:
        pass
    k = secrets.token_bytes(32)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'wb') as f:
        f.write(k)
    return k

# ---------------------------------------------------------------- service


class Board:
    def __init__(self):
        init()
        self.key = key_file()
        self.token_key = secrets.token_bytes(32)   # new at each start: old tokens stop working, the page asks again
        self.lock = threading.Lock()
        self.used = {}                               # nonce -> expiry
        self.seen = {}                               # who -> deque of post times
        self.all = deque()                           # post times, everybody
        self.blocklist = load_blocklist()
        self.pruned = 0
        # the counters survive a restart: they are rebuilt from the last day of messages
        with closing(db()) as con, con:
            self.forget(con)
            for ts, who in con.execute("SELECT ts, who FROM posts WHERE ts > ? AND who NOT IN ('', '-') ORDER BY ts", (int(time.time()) - 86400,)):
                self.all.append(ts)
                self.seen.setdefault(who, deque()).append(ts)

    @staticmethod
    def forget(con):
        """Old messages lose their author mark ('' is the owner, '-' is forgotten)."""
        con.execute("UPDATE posts SET who = '-' WHERE ts < ? AND who NOT IN ('', '-')", (int(time.time()) - KEEP_WHO,))

    def who(self, address):
        # one IPv6 subscriber owns a whole /64: count it as one visitor
        try:
            ip = ipaddress.ip_address(address)
            ip = getattr(ip, 'ipv4_mapped', None) or ip
            if ip.version == 6:
                ip = ipaddress.ip_network((ip, 64), strict=False).network_address
            address = str(ip)
        except ValueError:
            pass
        return hmac.new(self.key, address.encode(), hashlib.sha256).hexdigest()[:16]

    def token(self):
        body = f'{int(time.time())}.{secrets.token_hex(8)}'
        return body + '.' + hmac.new(self.token_key, body.encode(), hashlib.sha256).hexdigest()[:32]

    def token_ok(self, token):
        """None when good, else the reason. A token is used once."""
        if not isinstance(token, str) or len(token) > 80 or not token.isascii() or token.count('.') != 2:
            return 'token'
        ts, nonce, mac = token.split('.')
        good = hmac.new(self.token_key, f'{ts}.{nonce}'.encode(), hashlib.sha256).hexdigest()[:32]
        if not hmac.compare_digest(mac, good) or not ts.isdigit():
            return 'token'
        age = time.time() - int(ts)
        if age < TOKEN_MIN:
            return 'fast'
        if age > TOKEN_MAX:
            return 'token'
        now = time.time()
        for n in [n for n, exp in self.used.items() if exp < now]:
            del self.used[n]
        if nonce in self.used or len(self.used) > 20000:
            return 'token'
        self.used[nonce] = int(ts) + TOKEN_MAX
        return None

    def listing(self):
        with closing(db()) as con, con:
            rows = con.execute('SELECT id, ts, name, text, who FROM posts WHERE visible = 1 ORDER BY id DESC LIMIT ?', (SHOWN,)).fetchall()
            total = con.execute('SELECT COUNT(*) FROM posts WHERE visible = 1').fetchone()[0]
        # 'owner' cannot be produced by a visitor: only the moderation tool writes such a message
        return {'posts': [{'id': r[0], 'ts': r[1], 'name': r[2], 'text': r[3], 'owner': r[4] == ''} for r in rows], 'total': total,
                'limits': {'name': NAME_MAX, 'text': TEXT_MAX}, 'token': self.token()}

    def post(self, address, body):
        """Returns (status, payload)."""
        if not isinstance(body, dict):
            return 400, {'error': 'bad'}
        if body.get('hp'):                      # a field people never see; only robots fill it
            return 400, {'error': 'bad'}
        who = self.who(address)
        now = time.time()
        with self.lock:
            reason = self.token_ok(body.get('token'))
            if reason:
                return 400, {'error': reason}
            name, text, reason = check(body.get('name', ''), body.get('text', ''), self.blocklist)
            if reason:
                return 422, {'error': reason}
            if now - self.pruned > 60:      # forget the visitors who have nothing recent
                self.pruned = now
                for k in [k for k, v in self.seen.items() if not v or v[-1] < now - 86400]:
                    del self.seen[k]
            times = self.seen.get(who) or deque()   # kept only if the message is accepted
            while times and times[0] < now - 86400:
                times.popleft()
            while self.all and self.all[0] < now - 86400:
                self.all.popleft()
            if times and now - times[-1] < GAP:
                return 429, {'error': 'slow', 'wait': int(GAP - (now - times[-1])) + 1}
            if len(times) >= PER_DAY or sum(1 for t in times if t > now - 3600) >= PER_HOUR:
                return 429, {'error': 'quota'}
            if len(self.all) >= ALL_PER_DAY:
                return 429, {'error': 'full'}
            with closing(db()) as con, con:
                if con.execute('SELECT 1 FROM bans WHERE who = ?', (who,)).fetchone():
                    return 403, {'error': 'banned'}
                last = con.execute('SELECT text FROM posts ORDER BY id DESC LIMIT 30').fetchall()
                if any(fold(r[0]) == fold(text) for r in last):
                    return 422, {'error': 'again'}
                hold = meta(con, 'hold', '0') == '1' or sum(1 for t in self.all if t > now - 3600) >= BUSY_HOUR
                self.forget(con)
                cur = con.execute('INSERT INTO posts (ts, name, text, visible, who) VALUES (?, ?, ?, ?, ?)',
                                  (int(now), name, text, 0 if hold else 1, who))
                pid = cur.lastrowid
            times.append(now)
            self.seen[who] = times
            self.all.append(now)
        print(f'post {pid} by {name!r}{" held" if hold else ""}', flush=True)
        return 201, {'post': {'id': pid, 'ts': int(now), 'name': name, 'text': text}, 'held': hold}


class Handler(SimpleHTTPRequestHandler):
    server_version = 'board'
    sys_version = ''
    timeout = 8
    board = None
    static = None

    def log_message(self, *args):   # no access log: it would hold addresses
        pass

    def address(self):
        # nginx decides who the visitor is and says so here; nothing else can reach this port
        v = self.headers.get('X-Real-IP', '').strip()
        if v and len(v) <= 45 and re.fullmatch(r'[0-9A-Fa-f:.]+', v):
            return v
        return self.client_address[0]

    def reply(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == PATH:
            try:
                return self.reply(200, self.board.listing())
            except sqlite3.Error:
                return self.reply(503, {'error': 'offline'})
        if self.static and not path.startswith('/api/'):
            return super().do_GET()
        self.reply(404, {'error': 'nothing'})

    def do_HEAD(self):
        if self.static and not self.path.startswith('/api/'):
            return super().do_HEAD()
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        if self.path.split('?', 1)[0] != PATH:
            return self.reply(404, {'error': 'nothing'})
        # only the site's own pages may post
        origin = self.headers.get('Origin', '')
        if origin not in ORIGINS or self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
            return self.reply(403, {'error': 'origin'})
        if self.headers.get('Content-Type', '').split(';')[0].strip().lower() != 'application/json':
            return self.reply(415, {'error': 'bad'})
        try:
            length = int(self.headers.get('Content-Length', ''))
        except ValueError:
            return self.reply(411, {'error': 'bad'})
        if length <= 0 or length > BODY_MAX:
            return self.reply(413, {'error': 'long'})
        try:
            body = json.loads(self.rfile.read(length).decode('utf-8'))
        except (ValueError, UnicodeDecodeError, RecursionError):
            return self.reply(400, {'error': 'bad'})
        try:
            status, payload = self.board.post(self.address(), body)
        except sqlite3.Error:
            status, payload = 503, {'error': 'offline'}
        self.reply(status, payload)

    def refuse(self):
        self.reply(405, {'error': 'method'})

    do_PUT = do_DELETE = do_PATCH = do_OPTIONS = refuse


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64


def serve(args):
    if args.static and args.host not in ('127.0.0.1', 'localhost', '::1'):
        sys.exit('--static serves a whole folder: only on 127.0.0.1')
    Handler.board = Board()
    if args.static:                 # development only: the site and the board on one port
        Handler.static = os.path.abspath(args.static)
        handler = lambda *a, **k: Handler(*a, directory=Handler.static, **k)  # noqa: E731
    else:
        handler = Handler
    srv = Server((args.host, args.port), handler)
    print(f'board on {args.host}:{args.port}, origins {ORIGINS}', flush=True)
    srv.serve_forever()

# ---------------------------------------------------------------- moderation


def admin(args):
    init()
    with closing(db()) as con, con:
        if args.cmd == 'list':
            for r in con.execute('SELECT id, ts, visible, who, name, text FROM posts ORDER BY id DESC LIMIT ?', (args.n,)):
                mark = ' ' if r[2] else 'H'
                print(f'{r[0]:5d} {mark} {time.strftime("%Y-%m-%d %H:%M", time.localtime(r[1]))} {r[3]} <{r[4]}> {r[5]}')
            print('hold:', 'on' if meta(con, 'hold', '0') == '1' else 'off')
        elif args.cmd == 'rm':
            print(con.execute('DELETE FROM posts WHERE id = ?', (args.id,)).rowcount, 'removed')
        elif args.cmd == 'approve':
            print(con.execute('UPDATE posts SET visible = 1 WHERE id = ?', (args.id,)).rowcount, 'shown')
        elif args.cmd == 'hide':
            print(con.execute('UPDATE posts SET visible = 0 WHERE id = ?', (args.id,)).rowcount, 'hidden')
        elif args.cmd == 'ban':     # the author of a message: no more posts, and all theirs removed
            row = con.execute('SELECT who FROM posts WHERE id = ?', (args.id,)).fetchone()
            if not row or row[0] in ('', '-'):
                sys.exit('no such message, or its author is no longer known')
            con.execute('INSERT OR REPLACE INTO bans (who, ts) VALUES (?, ?)', (row[0], int(time.time())))
            print('banned', row[0] + ',', con.execute('DELETE FROM posts WHERE who = ?', (row[0],)).rowcount, 'removed')
        elif args.cmd == 'unban':
            print(con.execute('DELETE FROM bans WHERE who = ?', (args.who,)).rowcount, 'unbanned')
        elif args.cmd == 'hold':
            con.execute('INSERT OR REPLACE INTO meta (k, v) VALUES ("hold", ?)', ('1' if args.state == 'on' else '0',))
            print('hold', args.state)
        elif args.cmd == 'say':
            name, text, reason = check(args.name, args.text, (set(), []), owner=True)
            if reason:
                sys.exit(reason)
            con.execute('INSERT INTO posts (ts, name, text, visible, who) VALUES (?, ?, ?, 1, "")', (int(time.time()), name, text))
            print('posted as', name)


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('serve')
    s.add_argument('--host', default='0.0.0.0')
    s.add_argument('--port', type=int, default=8080)
    s.add_argument('--static', help='development: also serve this folder')
    s = sub.add_parser('list')
    s.add_argument('-n', type=int, default=40)
    for name in ('rm', 'approve', 'hide', 'ban'):
        sub.add_parser(name).add_argument('id', type=int)
    sub.add_parser('unban').add_argument('who')
    sub.add_parser('hold').add_argument('state', choices=['on', 'off'])
    s = sub.add_parser('say')
    s.add_argument('name')
    s.add_argument('text')
    args = p.parse_args()
    serve(args) if args.cmd == 'serve' else admin(args)


if __name__ == '__main__':
    main()
