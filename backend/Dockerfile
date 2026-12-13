# Common base image
FROM node:22-bookworm-slim AS base

# Install OpenSSL for Prisma compatibility
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Stage 1: Build the backend
FROM base AS builder

WORKDIR /app

# Copy dependency definitions
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy Prisma schema and migrations
COPY prisma ./prisma

# Generate Prisma Client
RUN npx prisma generate

# Copy the remaining backend source code
COPY . .

# Compile NestJS TypeScript into JavaScript
RUN npm run build

# Stage 2: Run the backend
FROM base AS runner

WORKDIR /app

ENV NODE_ENV=production

# Copy built application and required files
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package*.json ./

# Backend port
EXPOSE 3000

# Start NestJS
CMD ["npm", "run", "start:prod"]