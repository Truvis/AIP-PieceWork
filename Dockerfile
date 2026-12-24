# Dockerfile: Piecework as a small web server that also keeps everybody's saved puzzles.
#
#   docker compose up -d --build        build and start (see compose.yaml), then open http://localhost:8080/
#   docker build -t piecework .         only build the image
#
# There is no application code on the server and there are no accounts: nginx hands out the game and stores
# saved puzzles as files in /data. It runs as an unprivileged user that can write there and to /tmp only.

# The web server: nginx's own image for running as an ordinary user (101), listening on 8080. The tag follows
# nginx's stable branch, so "docker compose build --pull" picks up security fixes; for reproducible builds
# pass a digest instead:  --build-arg NGINX=nginxinc/nginx-unprivileged@sha256:...
# (Declared up here because a FROM line only sees arguments from before the first stage.)
ARG NGINX=nginxinc/nginx-unprivileged:stable-alpine-slim

# Build the page from the sources, so the image never ships one older than they are.
FROM node:22-alpine AS build
WORKDIR /app
COPY build.mjs ./
COPY docker ./docker
COPY src ./src
COPY fonts ./fonts
COPY photos/atlas-*.jpg ./photos/
RUN node build.mjs && node docker/prepare.mjs index.html docker/nginx.conf.template out && mkdir out/data

# Serve it.
FROM ${NGINX}
COPY --from=build /app/out/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out/index.html /usr/share/nginx/html/index.html
COPY --chmod=755 docker/40-piecework-hosts.sh /docker-entrypoint.d/40-piecework-hosts.sh
# The pictures come with their credits and licence texts, which must stay together.
COPY CREDITS.md LICENSE /usr/share/nginx/html/
COPY LICENSES /usr/share/nginx/html/LICENSES
COPY photos/*.jpg /usr/share/nginx/html/photos/
# Saved puzzles. An empty folder owned by the server's user: a new volume starts out as a copy of it.
COPY --from=build --chown=101:101 /app/out/data /data
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
