# Message board

`forum.py` is the whole service: Python standard library, SQLite file in `/data`.
The site talks to it at `/api/forum` on its own address; nginx passes that one path on.

## What a message can be

One line of plain text, 240 characters at most, reduced to printable ASCII and Latin-1
(no `<` or `>`, no control or invisible characters). A name is 16 characters of letters,
digits, space, `_ . -`. Links, addresses, long numbers, floods, repeats and the words in
`/data/blocklist.txt` are refused. The site draws messages as characters on a canvas and
never puts them in the page as HTML.

## Limits

One message every 20 s, 6 an hour and 15 a day per visitor, 200 a day in all. A post needs
a token given by the last read, at least 3 s old, used once, and the page's own `Origin`.
Visitors are remembered as a keyed hash of their address; the address is never written.

## Moderation

    docker exec plantincarrenard-forum python /app/forum.py list
    docker exec plantincarrenard-forum python /app/forum.py rm 12
    docker exec plantincarrenard-forum python /app/forum.py ban 12       # author of message 12
    docker exec plantincarrenard-forum python /app/forum.py hold on      # messages wait for `approve ID`
    docker exec plantincarrenard-forum python /app/forum.py say Côme "hello"

To remove someone's messages and stop them, use `ban`, not `rm`: once a message is
removed its author is no longer known. A ban holds for one address (one /64 in IPv6).
Messages written with `say` are the only ones the site shows in yellow.

Words to refuse go in `/data/blocklist.txt`, one per line (`*word` also catches it inside
other words and spelled out with spaces). Restart the container after changing it.

When more than 30 messages arrive within an hour, the following ones wait for `approve`.
The author mark of a message is erased after 30 days.

## Deployment

Compose service, on a network that has no way out and that only nginx shares:

    forum:
      build: ./forum
      container_name: plantincarrenard-forum
      restart: unless-stopped
      read_only: true
      cap_drop: [ALL]
      security_opt: ["no-new-privileges:true"]
      mem_limit: 96m
      pids_limit: 64
      cpus: 0.5
      volumes: ["forum_data:/data"]
      logging: { options: { max-size: "5m", max-file: "2" } }
      networks: [pic_forum]

    networks:
      pic_forum:
        internal: true

The nginx service joins `pic_forum` and keeps its other networks.

nginx, in `http` (the visitor is the address Cloudflare reports, and only the tunnel is believed):

    map $remote_addr $forum_key {
        default $remote_addr;
        "~^(?<p64>[0-9a-fA-F]+:[0-9a-fA-F]+:[0-9a-fA-F]+:[0-9a-fA-F]+):" $p64;
    }
    limit_req_zone $forum_key   zone=forum:5m rate=60r/m;
    limit_req_zone $server_name zone=forum_all:1m rate=20r/s;

in the server:

    set_real_ip_from <subnet of the tunnel's network>;
    real_ip_header CF-Connecting-IP;

    location = /api/forum {
        limit_req zone=forum burst=20 nodelay;
        limit_req zone=forum_all burst=40 nodelay;
        limit_req_status 429;
        limit_except GET POST { deny all; }
        client_max_body_size 4k;
        resolver 127.0.0.11 valid=30s ipv6=off;
        set $board http://forum:8080;
        proxy_pass $board;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header CF-Connecting-IP "";
        proxy_connect_timeout 3s;
        proxy_read_timeout 10s;
        add_header Cache-Control "no-store";
        include /etc/nginx/security-headers.conf;
    }
    location /api/ { return 404; }

## Development

    FORUM_DATA=/tmp/board FORUM_ORIGINS=http://localhost:8137 \
      python3 server/forum/forum.py serve --host 127.0.0.1 --port 8137 --static .
