FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json package-lock.json* ./
COPY apps/competitor-discovery/package.json ./apps/competitor-discovery/
COPY packages/types/package.json ./packages/types/
COPY packages/config/package.json ./packages/config/
COPY packages/db/package.json ./packages/db/
COPY packages/queue/package.json ./packages/queue/
COPY packages/ai/package.json ./packages/ai/
RUN npm install --ignore-scripts

# Build
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate --schema packages/db/prisma/schema.prisma
RUN npx tsc --project packages/types/tsconfig.json
RUN npx tsc --project packages/config/tsconfig.json
RUN npx tsc --project packages/db/tsconfig.json
RUN npx tsc --project packages/queue/tsconfig.json
RUN npx tsc --project packages/ai/tsconfig.json
RUN npx tsc --project apps/competitor-discovery/tsconfig.json

# Runner
FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app .
CMD ["node", "apps/competitor-discovery/dist/index.js"]
