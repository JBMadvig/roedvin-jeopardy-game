FROM node:24.21.0-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir /data && chown node:node /data
COPY *.js ./
USER node
CMD ["node", "server.js"]
