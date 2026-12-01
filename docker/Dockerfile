# Build context = repo root. Prefer host `pnpm install && pnpm build` first.
# Bases are local (no Docker Hub): b4f-rockynode for Node, debian:bookworm-slim for runtime.

FROM b4f-rockynode:10 AS nodebin

FROM debian:bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    PATH=/usr/local/node/bin:$PATH \
    LANG=C.UTF-8

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=nodebin /usr/local/nvm/versions/node/v22.22.2 /usr/local/node

# Workspace manifests + lockfile
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY prisma/package.json prisma/
COPY backend/package.json backend/
COPY web/package.json web/

# Installed deps (pnpm virtual store) + generated Prisma client + built artifacts
COPY node_modules ./node_modules
COPY prisma ./prisma
COPY backend ./backend
COPY web/dist ./web/dist
COPY web/public ./web/public
COPY web/package.json web/
# Packaged Debian changelogs for Settings version history
COPY debian/changelog ./backend/changelog/en
COPY debian/changelog-zh_CN ./backend/changelog/zh_CN

RUN mkdir -p /app/data \
  && ln -sf /usr/local/node/bin/node /usr/local/bin/node \
  && ln -sf /usr/local/node/bin/pnpm /usr/local/bin/pnpm \
  && node -v && pnpm -v

ENV DATABASE_URL="file:/app/data/quotavault.db" \
    PORT=6745 \
    HOST=0.0.0.0
VOLUME ["/app/data"]
EXPOSE 6745
# Schema is applied via host migrate/push or by shipping a complete SQLite file.
# Avoid `prisma db push` here — it may try to re-fetch engines at boot.
CMD ["node", "backend/dist/server.js"]
