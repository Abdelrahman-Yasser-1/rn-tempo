# The website of the portal: files, and a web server that knows how to serve them. It holds no secret.
# Build it from the server folder: docker build -f docker/portal.Dockerfile .
FROM node:24.24.0-alpine AS build
WORKDIR /server
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml tsconfig.base.json ./
COPY api/package.json api/
COPY portal/package.json portal/
RUN yarn workspaces focus portal
# The website sends requests as the contract describes them.
COPY api/src/contract api/src/contract
COPY portal portal
RUN yarn workspace portal build

FROM caddy:2.11.9-alpine AS portal
# The program may open port 80 by default. With `cap_drop: [ALL]` it would then not start at all.
RUN setcap -r /usr/bin/caddy
COPY docker/portal.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /server/portal/dist /srv
USER nobody
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --start-interval=1s \
  CMD ["wget", "--quiet", "--spider", "http://127.0.0.1:8080/health"]
