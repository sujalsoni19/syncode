#stage 1
FROM node:22-slim AS deps

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

#stage 2
FROM node:22-slim

WORKDIR /app

ENV NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules

COPY . .

USER node

EXPOSE 4000

CMD ["npm", "start"]

