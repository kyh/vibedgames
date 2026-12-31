# syntax=docker/dockerfile:1.7
# Recipes that need ffmpeg or gltf-transform, and the `tool` recipe, which runs the built vg CLI. Built from apps/media/container by cf deploy.
FROM node:22-bookworm-slim

ARG KTX_VERSION=4.3.2
ARG GLTF_TRANSFORM_VERSION=4.5.1

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg fonts-dejavu-core tar \
  && rm -rf /var/lib/apt/lists/*

ADD --checksum=sha256:fa0670f157b77bc67e2da00fb4825a2df69a1a0ed12058626c9852dd23b90f07 https://github.com/KhronosGroup/KTX-Software/releases/download/v${KTX_VERSION}/KTX-Software-${KTX_VERSION}-Linux-x86_64.deb /tmp/ktx.deb
RUN apt-get update \
  && apt-get install -y --no-install-recommends /tmp/ktx.deb \
  && rm -rf /var/lib/apt/lists/* /tmp/ktx.deb

RUN npm install --global --omit=dev "@gltf-transform/cli@${GLTF_TRANSFORM_VERSION}" sharp \
  && npm cache clean --force

COPY dist/server.mjs /app/server.mjs
COPY dist/vg /app/vg

ENV RECIPE_ROOT=/tmp/work PORT=8080 VG_CLI=/app/vg/dist/index.js
USER node
EXPOSE 8080
CMD ["node", "/app/server.mjs"]
