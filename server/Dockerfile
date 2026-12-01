FROM node:24-alpine AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS build
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter server build

FROM base AS production-deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY . .
RUN pnpm install --filter server --prod --frozen-lockfile

FROM build AS migrator
WORKDIR /app
CMD ["pnpm", "--filter", "server", "db:migrate"]

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
ENV PORT=5000
RUN apk add --no-cache libstdc++
WORKDIR /app
COPY --from=production-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=production-deps --chown=node:node /app/server/node_modules /app/server/node_modules
COPY --from=build --chown=node:node /app/server/package.json /app/server/package.json
COPY --from=build --chown=node:node /app/server/dist /app/server/dist
COPY --from=build --chown=node:node /app/server/drizzle /app/server/drizzle
WORKDIR /app/server
USER node
CMD ["node", "dist/server.js"]
