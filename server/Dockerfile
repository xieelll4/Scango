# Prescription Reader AI server: a small Node image with only what the server needs.
# Build from this folder:   docker build -t prescription-ai-server .
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY index.js claudeExtractor.js ./
COPY recognizers ./recognizers

# Listen on all interfaces inside the container; put HTTPS in front (see DEPLOY.md).
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "index.js"]
