# syntax=docker/dockerfile:1.7
# Recipes that need Blender. Built by cf deploy.
FROM node:22-bookworm-slim

ARG BLENDER_SERIES=5.2
ARG BLENDER_VERSION=5.2.6

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg python3 python3-numpy \
     python3-pil xz-utils libegl1 libgl1 libice6 libsm6 libxfixes3 libxi6 libxkbcommon0 \
     libxrender1 libxxf86vm1 \
  && rm -rf /var/lib/apt/lists/*

ADD --checksum=sha256:cb46b4a3f2cb033e4a1813d024ca5b184bd8738194e5aca8e6d313cd8a4cde4e https://download.blender.org/release/Blender${BLENDER_SERIES}/blender-${BLENDER_VERSION}-linux-x64.tar.xz /tmp/blender.tar.xz
RUN tar -xJf /tmp/blender.tar.xz -C /opt \
  && ln -s "/opt/blender-${BLENDER_VERSION}-linux-x64/blender" /usr/local/bin/blender \
  && rm /tmp/blender.tar.xz

WORKDIR /app
COPY --chmod=0444 dist/server.mjs /app/server.mjs

ENV RECIPE_ROOT=/tmp/work PORT=8080
USER node
EXPOSE 8080
CMD ["node", "/app/server.mjs"]
