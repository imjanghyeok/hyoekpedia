FROM node:24.13.0-bookworm-slim AS dependencies

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24.13.0-bookworm-slim AS builder

WORKDIR /app
ARG API_ORIGIN=http://localhost:8080
ENV API_ORIGIN=${API_ORIGIN}
COPY --from=dependencies /app/node_modules ./node_modules
COPY . ./
RUN npm run build \
  && test -s public/third-party-notices.txt

FROM node:24.13.0-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN groupadd --gid 1001 nextjs \
  && useradd --uid 1001 --gid nextjs --create-home nextjs

WORKDIR /app
COPY --from=builder --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nextjs /app/public ./public

COPY --from=builder --chown=nextjs:nextjs /app/LICENSE /app/LICENSE

USER nextjs
EXPOSE 3000

CMD ["node", "server.js"]
