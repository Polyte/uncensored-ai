FROM node:24-bookworm-slim

ENV CI=true \
    ELECTRON_SKIP_BINARY_DOWNLOAD=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends bash ca-certificates curl git openssh-client procps \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable \
    && corepack prepare yarn@1.22.22 --activate

WORKDIR /opt/zeu/ide

COPY package.json package-lock.json ./
COPY app/package.json app/package.json
COPY zeu-ai/package.json zeu-ai/package.json
RUN npm ci

COPY app app
COPY zeu-ai zeu-ai
RUN yarn build:prod

RUN mkdir -p /workspace /home/node/.zeu-ide \
    && chown -R node:node /workspace /home/node/.zeu-ide

USER node
WORKDIR /opt/zeu/ide/app

EXPOSE 4321
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 \
    CMD curl --fail --silent http://127.0.0.1:4321/ >/dev/null || exit 1

CMD ["./node_modules/.bin/theia", "start", "--app-target=browser", "--hostname=0.0.0.0", "--port=4321"]
