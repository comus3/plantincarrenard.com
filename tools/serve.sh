#!/bin/sh
# local preview http://localhost:8137
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root" && exec python3 -m http.server 8137 --bind 127.0.0.1
