# Cold Aisle: static build served by nginx (for Coolify or any container host).
#   docker build -t cold-aisle .
#   docker run --rm -p 8080:80 cold-aisle      then open http://localhost:8080

# 1. Build: install exact dependencies, check content and types, bundle the PWA.
FROM node:24-alpine AS build
WORKDIR /app
ENV CI=true
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2. Serve: only the built files and the nginx config.
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
