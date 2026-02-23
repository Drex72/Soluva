FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json package-lock.json* ./
COPY apps/source-reddit/package.json ./apps/source-reddit/
COPY packages/types/package.json ./packages/types/
COPY packages/config/package.json ./packages/config/
COPY packages/db/package.json ./packages/db/
COPY packages/queue/package.json ./packages/queue/
RUN npm install --ignore-scripts

# Build
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx tsc --project packages/types/tsconfig.json
RUN npx tsc --project packages/config/tsconfig.json
RUN npx tsc --project packages/db/tsconfig.json
RUN npx tsc --project packages/queue/tsconfig.json
RUN npx tsc --project apps/source-reddit/tsconfig.json

# Runner
FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app .
CMD ["node", "apps/source-reddit/dist/index.js"]
