
# Stage 1: Build React frontend
FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Copy dependency files
COPY package*.json ./

# Install dependencies
RUN npm ci

# API URL used by the browser
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL

# Copy frontend source code
COPY . .

# Build production frontend
RUN npm run build

# Stage 2: Serve frontend using Nginx
FROM nginx:alpine AS runner

# Copy production files into Nginx
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy our custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
