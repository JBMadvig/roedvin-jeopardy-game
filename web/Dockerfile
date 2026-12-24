FROM node:24.21.0-alpine AS build
WORKDIR /web
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM caddy:2.11.9-alpine
COPY --from=build /web/dist/web/browser /srv
COPY Caddyfile /etc/caddy/Caddyfile
