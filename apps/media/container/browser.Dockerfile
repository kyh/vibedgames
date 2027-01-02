# syntax=docker/dockerfile:1.7
# Recipes that need a browser: render-model (headless Chromium with SwiftShader WebGL, plus the vite
# and three a generated factory is served with), and the playtest recipes, which run the built vg
# CLI's `vg playtest run|canvas|scripted` against an uploaded build through agent-browser on that same
# Chromium. Built from apps/media/container by cf deploy.
FROM node:22-bookworm-slim

ARG PLAYWRIGHT_VERSION=1.65.1
ARG VITE_VERSION=8.3.8
ARG THREE_VERSION=0.186.1
ARG AGENT_BROWSER_VERSION=0.45.0

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates tar \
  && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
WORKDIR /opt/render

# Three layers: in one they are 300 MB, and a push gives up after 30 seconds (see blender.Dockerfile).
RUN echo '{"name":"render-modules","private":true,"type":"module"}' > package.json \
  && npm install --omit=dev --no-audit --no-fund \
     "playwright@${PLAYWRIGHT_VERSION}" "vite@${VITE_VERSION}" "three@${THREE_VERSION}" \
  && npm install -g --no-audit --no-fund "agent-browser@${AGENT_BROWSER_VERSION}" \
  && npm cache clean --force \
  && chmod -R a+rX /opt/render

RUN npx playwright install-deps chromium \
  && rm -rf /var/lib/apt/lists/*

RUN npx playwright install --only-shell chromium \
  && ln -s "$(find /opt/pw-browsers -type f -name chrome-headless-shell | head -n 1)" /usr/local/bin/chrome-headless-shell \
  && test -x /usr/local/bin/chrome-headless-shell \
  && chmod -R a+rX /opt/pw-browsers

COPY dist/server.mjs /app/server.mjs
COPY dist/vg /app/vg

ENV RECIPE_ROOT=/tmp/work PORT=8080 HOME=/tmp VG_RENDER_MODULES=/opt/render \
  VG_CLI=/app/vg/dist/index.js VG_AGENT_BROWSER_BIN=/usr/local/bin/agent-browser \
  AGENT_BROWSER_EXECUTABLE_PATH=/usr/local/bin/chrome-headless-shell \
  AGENT_BROWSER_ARGS="--no-sandbox,--use-angle=swiftshader,--enable-unsafe-swiftshader"
WORKDIR /tmp
USER node
EXPOSE 8080
CMD ["node", "/app/server.mjs"]
