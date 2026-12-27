# Stage 1 — Build TypeScript + Vite
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json tsconfig.node.json vite.config.ts ./
COPY src ./src

# Utilise /api (proxifié par Nginx vers le conteneur backend:8080)
ENV VITE_API_URL=/api
RUN npm run build

# Stage 2 — Serveur statique Nginx + proxy /api -> backend
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
