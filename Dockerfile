FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY index.html manifest.webmanifest ./
COPY css ./css
COPY js ./js
COPY icons ./icons
COPY server.js ./
COPY scripts ./scripts

EXPOSE 8080

CMD ["node", "server.js"]
