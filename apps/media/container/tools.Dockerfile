# syntax=docker/dockerfile:1.7
# Recipes that need ffmpeg or gltf-transform, and the `tool` recipe, which runs the built vg CLI. Built from apps/media/container by cf deploy.
FROM node:22-bookworm-slim

ARG KTX_VERSION=4.4.2
ARG GLTF_TRANSFORM_VERSION=4.5.1

# ffmpeg in two layers: in one it is 175 MB, and a push gives up after 30 seconds (see blender.Dockerfile).
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates fonts-dejavu-core libavcodec59 tar \
  && rm -rf /var/lib/apt/lists/*

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

ADD --checksum=sha256:ca635ed489d8bf54fac8d7687056c651193de0740830a7738cc034adc63e3027 https://github.com/KhronosGroup/KTX-Software/releases/download/v${KTX_VERSION}/KTX-Software-${KTX_VERSION}-Linux-x86_64.deb /tmp/ktx.deb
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
