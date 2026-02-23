FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json package-lock.json* ./
COPY apps/api/package.json ./apps/api/
COPY packages/types/package.json ./packages/types/
COPY packages/config/package.json ./packages/config/
COPY packages/db/package.json ./packages/db/
COPY packages/ai/package.json ./packages/ai/
RUN npm install --ignore-scripts

# Build
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate --schema=packages/db/prisma/schema.prisma
RUN npx tsc --project packages/types/tsconfig.json
RUN npx tsc --project packages/config/tsconfig.json
RUN npx tsc --project packages/db/tsconfig.json
RUN npx tsc --project packages/ai/tsconfig.json
RUN npx tsc --project apps/api/tsconfig.json

# Runner
FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app .
EXPOSE 4000
CMD ["node", "apps/api/dist/index.js"]
