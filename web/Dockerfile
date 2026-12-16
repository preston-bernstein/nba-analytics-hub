# Web app image: builds the Vite app, then serves it with Caddy.
# Caddy also forwards /api/* to the API (prefix removed), so the browser
# talks to one origin. Build from the repo root:
#   docker build -f web/Dockerfile -t nba-web .

FROM node:22-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages ./packages
COPY api/package.json ./api/package.json
COPY web/package.json ./web/package.json
COPY web-e2e/package.json ./web-e2e/package.json
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npx vite build --config web/vite.config.ts

# The caddy image still ships klauspost/compress 1.20.1 and x/net 0.60.0, which have fixed HIGH findings. Rebuild the
# same caddy release with the fixed versions of those two modules, until the image catches up.
FROM golang:1.26-alpine@sha256:d8fb4fff81351d1107e8cf6e1e542e556dcb78bb55e70631c65813e4a4e685dd AS caddy-build
WORKDIR /src
ENV CGO_ENABLED=0
RUN go mod init caddybuild \
  && printf 'package main\n\nimport (\n\tcaddycmd "github.com/caddyserver/caddy/v2/cmd"\n\t_ "github.com/caddyserver/caddy/v2/modules/standard"\n)\n\nfunc main() { caddycmd.Main() }\n' > main.go \
  && go get github.com/caddyserver/caddy/v2@v2.11.9 github.com/klauspost/compress@v1.20.2 golang.org/x/net@v0.65.0 \
  && go mod tidy \
  && go build -trimpath -o /out/caddy .

FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
# A base digest lags the fixes, and the image scan fails on any fixable HIGH finding.
RUN apk upgrade --no-cache
COPY --from=caddy-build /out/caddy /usr/bin/caddy
COPY web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/web/dist /srv
# API_UPSTREAM is the API's host:port on the Docker network.
ENV API_UPSTREAM=api:3000
# Caddy keeps its state under XDG_*, so a read-only root and a non-root user both work.
ENV XDG_CONFIG_HOME=/tmp/caddy-config XDG_DATA_HOME=/tmp/caddy-data
EXPOSE 80
# Binding :80 as a non-root user needs net.ipv4.ip_unprivileged_port_start=0 (the Docker default, and a pod sysctl).
USER 1000:1000
