# Two images come out of this file. `api` runs the API. `tools` applies migrations and adds demo data.
# Build them from the server folder: docker build -f docker/api.Dockerfile --target api .
FROM node:24.24.0-alpine AS base
WORKDIR /server
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml tsconfig.base.json ./
COPY api/package.json api/
# Yarn needs to know every workspace, but only the packages of the API are installed.
COPY portal/package.json portal/

FROM base AS packages
RUN yarn workspaces focus api

FROM base AS production-packages
RUN yarn workspaces focus api --production

FROM packages AS build
COPY api api
RUN yarn workspace api build

FROM node:24.24.0-alpine AS tools
WORKDIR /server
# CI keeps Prisma from asking questions and from writing files into the image.
ENV NODE_ENV=production CI=1 DO_NOT_TRACK=1 CHECKPOINT_DISABLE=1
# The package managers are not needed at run time, and their own packages need security updates.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn*
COPY --from=packages /server/node_modules node_modules
COPY package.json ./
COPY api api
WORKDIR /server/api
USER node
CMD ["node", "../node_modules/prisma/dist/prisma.js", "db", "migrate"]

FROM node:24.24.0-alpine AS api
WORKDIR /server
ENV NODE_ENV=production PORT=4000
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn*
COPY --from=production-packages /server/node_modules node_modules
COPY api/package.json api/
COPY --from=build /server/api/dist api/dist
WORKDIR /server/api
# A volume that is mounted here belongs to the same user as the folder.
RUN mkdir /pictures && chown node:node /pictures
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=6s --start-period=20s --start-interval=1s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/v1/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/server.mjs"]
