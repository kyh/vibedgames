# syntax=docker/dockerfile:1.7
# Recipes that need a browser (render-model): headless Chromium with SwiftShader WebGL, plus the
# vite and three a generated factory is served with. Built from apps/media/container by cf deploy.
FROM node:22-bookworm-slim

ARG PLAYWRIGHT_VERSION=1.65.1
ARG VITE_VERSION=8.3.8
ARG THREE_VERSION=0.186.1

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates tar \
  && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
WORKDIR /opt/render
RUN echo '{"name":"render-modules","private":true,"type":"module"}' > package.json \
  && npm install --omit=dev --no-audit --no-fund \
     "playwright@${PLAYWRIGHT_VERSION}" "vite@${VITE_VERSION}" "three@${THREE_VERSION}" \
  && npx playwright install --with-deps --only-shell chromium \
  && npm cache clean --force \
  && chmod -R a+rX /opt/pw-browsers /opt/render

COPY dist/server.mjs /app/server.mjs

ENV RECIPE_ROOT=/tmp/work PORT=8080 HOME=/tmp VG_RENDER_MODULES=/opt/render
WORKDIR /tmp
USER node
EXPOSE 8080
CMD ["node", "/app/server.mjs"]
