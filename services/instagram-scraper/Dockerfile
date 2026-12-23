FROM node:22-alpine
RUN apk add --no-cache chromium ffmpeg
WORKDIR /app
ENV NODE_ENV=production CHROMIUM_PATH=/usr/bin/chromium-browser
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 8080
CMD ["node", "src/server.mjs"]
