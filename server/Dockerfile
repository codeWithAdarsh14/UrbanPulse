FROM node:24-bookworm-slim

WORKDIR /app

# Install production dependencies using lockfile
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy backend source files
COPY server.js ./
COPY config ./config
COPY controllers ./controllers
COPY middleware ./middleware
COPY models ./models
COPY routes ./routes
COPY services ./services
COPY utils ./utils

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

CMD ["node", "server.js"]
