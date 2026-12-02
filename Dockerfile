FROM node:24-bookworm-slim AS web
WORKDIR /src
COPY apps/web/package*.json ./
RUN npm ci
COPY apps/web/ ./
RUN npm run build

FROM golang:1.26-bookworm AS go
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY apps/api ./apps/api
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -o /app ./apps/api

FROM debian:bookworm-slim
COPY --from=go /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
RUN groupadd -g 10001 app && useradd -u 10001 -g app app && mkdir /attachments && chown app:app /attachments
COPY --from=go /app /app
COPY --from=web /src/dist /web
ENV WEB_ROOT=/web ATTACHMENT_ROOT=/attachments
USER app
EXPOSE 8080
ENTRYPOINT ["/app"]
