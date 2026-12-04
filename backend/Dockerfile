FROM node:22-alpine AS dependencies
WORKDIR /app
COPY backend/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node backend/app.js ./app.js
USER node
EXPOSE 3000
CMD ["node", "app.js"]
