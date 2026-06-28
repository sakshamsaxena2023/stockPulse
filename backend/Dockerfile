# Stage 1: Build dependencies
FROM node:18-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./

RUN npm install --only=production --legacy-peer-deps

# Stage 2: Production service run
FROM node:18-alpine

WORKDIR /usr/src/app

COPY --from=builder --chown=node:node /usr/src/app/node_modules ./node_modules
COPY --chown=node:node . .

RUN mkdir -p /usr/src/app/uploads && chown -R node:node /usr/src/app/uploads

# Set production env
ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

# Non-root user for security compliance
USER node

CMD ["node", "server.js"]
