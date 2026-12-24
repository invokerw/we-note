FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS web
ARG WENOTE_VERSION=1.15.0
WORKDIR /src
COPY apps/web/package*.json ./
RUN npm ci
COPY apps/web/ ./
COPY skills/ /skills/
RUN VITE_WENOTE_CLIENT_VERSION="$WENOTE_VERSION" npm run build

FROM golang:1.27-bookworm AS api
WORKDIR /src
COPY services/api/go.mod services/api/go.sum ./
RUN go mod download
COPY services/api/ ./
RUN CGO_ENABLED=1 go build -mod=readonly -trimpath -o /out/wenote-api ./cmd/wenote-api

FROM debian:bookworm-slim
ARG WENOTE_VERSION=1.15.0
ARG WENOTE_UPGRADE_URL=
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o 10001 -g 10001 -m 0750 /app/data
WORKDIR /app
ENV WENOTE_SERVER_VERSION="$WENOTE_VERSION" \
    WENOTE_MIN_CLIENT_VERSION=1.1.0 \
    WENOTE_UPGRADE_URL="$WENOTE_UPGRADE_URL"
COPY --from=api /out/wenote-api /usr/local/bin/wenote-api
COPY --from=web /src/dist/ ./web/
USER 10001:10001
EXPOSE 8080
VOLUME ["/app/data"]
ENTRYPOINT ["wenote-api", "-web-dir", "/app/web"]
