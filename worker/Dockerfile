# Worker de AFRODITAS para EasyPanel. Contexto de build: la carpeta worker/.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY index.mjs jobs.mjs ./
USER node
CMD ["node", "index.mjs"]
