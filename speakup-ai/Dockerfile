# One image: the API, and the web app it serves.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
# Speech runs on the processor, so leave out 400 MB of graphics card libraries.
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run db:generate -w @speakup/api && npm run build:api && npm run build:web

FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
RUN npm ci --omit=dev --no-audit --no-fund -w @speakup/api && npm cache clean --force
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/mobile/dist web
ENV NODE_ENV=production PORT=4000 DATA_DIR=/data WEB_DIST=/app/web
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
WORKDIR /app/apps/api
EXPOSE 4000
HEALTHCHECK --interval=30s --start-period=60s CMD node -e "fetch('http://localhost:4000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/server.js"]
