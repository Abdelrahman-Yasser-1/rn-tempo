# Strapi, for teams that write their content there. Its folder is the build context:
#   docker build -f docker/strapi.Dockerfile strapi
FROM node:24.24.0-alpine AS packages
WORKDIR /strapi
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable

FROM packages AS build
ENV NODE_ENV=production STRAPI_TELEMETRY_DISABLED=true
COPY . .
# The build reads the settings but keeps none of them. These values exist only while it runs: the
# real ones come from the environment, and Strapi does not start without them.
RUN ADMIN_JWT_SECRET=build API_TOKEN_SALT=build TRANSFER_TOKEN_SALT=build ENCRYPTION_KEY=build \
  APP_KEYS=build DATABASE_URL=postgres://build yarn build
RUN yarn workspaces focus --production
# Only building needs esbuild. Without it, nobody has to update it in a running image.
RUN find node_modules -type d -name '@esbuild' -prune -exec rm -rf {} +

FROM node:24.24.0-alpine AS strapi
WORKDIR /strapi
ENV NODE_ENV=production PORT=1337 STRAPI_TELEMETRY_DISABLED=true STRAPI_DISABLE_UPDATE_NOTIFICATION=true
# The package managers are not needed at run time, and their own packages need security updates.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn*
COPY --from=build --chown=node:node /strapi ./
USER node
EXPOSE 1337
HEALTHCHECK --interval=10s --timeout=6s --start-period=60s --start-interval=2s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/_health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "node_modules/@strapi/strapi/bin/strapi.js", "start"]
