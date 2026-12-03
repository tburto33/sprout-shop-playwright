# Multi-stage build: one Dockerfile, two images.
#   docker build --target app   -> tiny image that only serves the site
#   docker build --target tests -> Playwright image with browsers + the test suite

# ---------- app: the Sprout Shop site ----------
FROM node:22-alpine AS app
WORKDIR /app
ENV NODE_ENV=production PORT=3000
# server.js has zero npm dependencies, so no npm install is needed.
COPY server.js ./
COPY public ./public
EXPOSE 3000
USER node
CMD ["node", "server.js"]

# ---------- tests: Playwright runner ----------
# Keep this tag in sync with @playwright/test in package-lock.json,
# otherwise the browsers in the image won't match what the test runner expects.
FROM mcr.microsoft.com/playwright:v1.65.1-noble AS tests
WORKDIR /app
# Install deps first so this layer is cached until package*.json changes.
COPY package.json package-lock.json ./
RUN npm ci
COPY playwright.config.ts tsconfig.json ./
COPY tests ./tests
CMD ["npx", "playwright", "test"]

# ---------- runner: webhook service that runs the suite on demand ----------
# Builds on the tests image because the runner launches Playwright itself, so it needs
# the same browsers and test files. Node runs the TypeScript directly (type stripping).
FROM tests AS runner
COPY runner ./runner
ENV RUNNER_PORT=4000 RUNNER_DATA_DIR=/app/runner-data
EXPOSE 4000
CMD ["node", "--disable-warning=ExperimentalWarning", "runner/src/index.ts"]
