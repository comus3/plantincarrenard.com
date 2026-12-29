#!/bin/sh
# local preview with the message board: http://localhost:8137
root="$(cd "$(dirname "$0")/.." && pwd)"
FORUM_DATA="${FORUM_DATA:-/tmp/pc1-board}" FORUM_ORIGINS=http://localhost:8137 \
  exec python3 "$root/server/forum/forum.py" serve --host 127.0.0.1 --port 8137 --static "$root"
