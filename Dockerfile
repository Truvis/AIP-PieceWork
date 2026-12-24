# Dockerfile: Piecework as a small static web server.
#
#   docker compose up -d --build        build and start (see compose.yaml), then open http://localhost:8080/
#   docker build -t piecework .         only build the image
#
# There is nothing on the server but files: no application code, no database, no accounts. Saved puzzles
# stay in each player's browser. The image therefore has little to attack, and it is run as an
# unprivileged user that cannot write anywhere except /tmp.

# The web server: nginx's own image for running as an ordinary user (101), listening on 8080. The tag follows
# nginx's stable branch, so "docker compose build --pull" picks up security fixes; for reproducible builds
# pass a digest instead:  --build-arg NGINX=nginxinc/nginx-unprivileged@sha256:...
# (Declared up here because a FROM line only sees arguments from before the first stage.)
ARG NGINX=nginxinc/nginx-unprivileged:stable-alpine-slim

# Build index.html from the sources, so the image never ships a page older than they are.
FROM node:22-alpine AS build
WORKDIR /app
COPY build.mjs ./
COPY docker ./docker
COPY src ./src
COPY fonts ./fonts
COPY photos/atlas-*.jpg ./photos/
RUN node build.mjs && node docker/nginx-conf.mjs index.html docker/nginx.conf.template > default.conf

# Serve it.
FROM ${NGINX}
COPY --from=build /app/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/index.html /usr/share/nginx/html/index.html
# The pictures come with their credits and licence texts, which must stay together.
COPY CREDITS.md LICENSE /usr/share/nginx/html/
COPY LICENSES /usr/share/nginx/html/LICENSES
COPY photos/*.jpg /usr/share/nginx/html/photos/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
