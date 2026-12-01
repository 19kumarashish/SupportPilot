FROM node:24-alpine AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS build
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY . .
RUN pnpm install --filter client... --frozen-lockfile
ARG NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN pnpm --filter client build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
RUN addgroup -S nextjs && adduser -S nextjs -G nextjs
COPY --from=build --chown=nextjs:nextjs /app/client/.next/standalone ./
COPY --from=build --chown=nextjs:nextjs /app/client/.next/static ./.next/static
COPY --from=build --chown=nextjs:nextjs /app/client/public ./public
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
