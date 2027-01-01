# syntax=docker/dockerfile:1.7
# Recipes that need Blender. Built by cf deploy.
#
# Blender is copied in as eight layers with fixed timestamps. The registry takes about a second per
# 20 MB to accept a layer and docker push gives up after 30, so one 500 MB layer failed deploys at
# random. Fixed timestamps give a layer the same digest in every build, so a deploy that keeps the
# Blender version uploads none of them.
FROM node:22-bookworm-slim AS blender

ARG BLENDER_SERIES=5.2
ARG BLENDER_VERSION=5.2.6

RUN apt-get update && apt-get install -y --no-install-recommends xz-utils

ADD --checksum=sha256:cb46b4a3f2cb033e4a1813d024ca5b184bd8738194e5aca8e6d313cd8a4cde4e https://download.blender.org/release/Blender${BLENDER_SERIES}/blender-${BLENDER_VERSION}-linux-x64.tar.xz /tmp/blender.tar.xz
RUN mkdir /tmp/blender /layers \
  && tar -xJf /tmp/blender.tar.xz -C /tmp/blender --strip-components=1 \
  && cd /tmp/blender \
  && find . ! -type d -printf '%s\t%P\n' | LC_ALL=C sort -t "$(printf '\t')" -k 2 > /tmp/files \
  && awk -F '\t' 'NR == FNR { total += $1; next } { print $2 > ("/tmp/layer." int(sum * 8 / total)); sum += $1 }' /tmp/files /tmp/files \
  && for layer in 0 1 2 3 4 5 6 7; do \
       mkdir -p "/layers/$layer/opt/blender" \
       && tar -cf - --files-from "/tmp/layer.$layer" | tar -xf - -C "/layers/$layer/opt/blender" || exit 1; \
     done \
  && test "$(find . ! -type d | wc -l)" = "$(find /layers ! -type d | wc -l)" \
  && find /layers -type d -exec touch -d @0 {} +

FROM node:22-bookworm-slim

# Two layers for the same reason: in one they are about 200 MB, and timed out.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates python3 python3-numpy python3-pil \
     libegl1 libgl1 libice6 libsm6 libxfixes3 libxi6 libxkbcommon0 libxrender1 libxxf86vm1 \
  && rm -rf /var/lib/apt/lists/*

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/* \
  && ln -s /opt/blender/blender /usr/local/bin/blender

COPY --link --from=blender /layers/0 /
COPY --link --from=blender /layers/1 /
COPY --link --from=blender /layers/2 /
COPY --link --from=blender /layers/3 /
COPY --link --from=blender /layers/4 /
COPY --link --from=blender /layers/5 /
COPY --link --from=blender /layers/6 /
COPY --link --from=blender /layers/7 /

WORKDIR /app
COPY --chmod=0444 dist/server.mjs /app/server.mjs

ENV RECIPE_ROOT=/tmp/work PORT=8080
USER node
EXPOSE 8080
CMD ["node", "/app/server.mjs"]
