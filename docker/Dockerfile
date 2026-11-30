FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml ./
COPY prisma/package.json prisma/
COPY backend/package.json backend/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile=false
COPY . .
RUN pnpm -C prisma generate \
  && pnpm -C backend build \
  && pnpm -C web build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /app /app
RUN mkdir -p /data
ENV DATABASE_URL="file:/data/quotavault.db"
ENV PORT=6745
ENV HOST=0.0.0.0
VOLUME ["/data"]
EXPOSE 6745
CMD ["sh", "-c", "pnpm -C prisma exec prisma db push --skip-generate && node backend/dist/server.js"]
