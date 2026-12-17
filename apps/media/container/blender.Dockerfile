# syntax=docker/dockerfile:1.7
# Recipes that need Blender. Built by cf deploy.
FROM node:22-bookworm-slim

ARG BLENDER_SERIES=4.2
ARG BLENDER_VERSION=4.2.23

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg python3 python3-numpy \
     python3-pil xz-utils libegl1 libgl1 libice6 libsm6 libxfixes3 libxi6 libxkbcommon0 \
     libxrender1 libxxf86vm1 \
  && rm -rf /var/lib/apt/lists/*

ADD --checksum=sha256:bea0eb3146be13eae6225409a117b215184f41b7f79e799f97cb3abb8f6dc404 https://download.blender.org/release/Blender${BLENDER_SERIES}/blender-${BLENDER_VERSION}-linux-x64.tar.xz /tmp/blender.tar.xz
RUN tar -xJf /tmp/blender.tar.xz -C /opt \
  && ln -s "/opt/blender-${BLENDER_VERSION}-linux-x64/blender" /usr/local/bin/blender \
  && rm /tmp/blender.tar.xz

WORKDIR /app
COPY --chmod=0444 dist/server.mjs /app/server.mjs

ENV RECIPE_ROOT=/tmp/work PORT=8080
USER node
EXPOSE 8080
CMD ["node", "/app/server.mjs"]
