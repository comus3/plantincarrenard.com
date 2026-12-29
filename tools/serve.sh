#!/bin/sh
# local preview: http://localhost:8137
cd "$(dirname "$0")/.." && exec python3 -m http.server 8137 --bind 127.0.0.1
