FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PORT=5000

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && mkdir -p uploads \
    && chown -R node:node /app

COPY --chown=node:node . .

USER node

EXPOSE 5000

CMD ["npm", "start"]
