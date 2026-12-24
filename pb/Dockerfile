# 2. PocketBase runtime
FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
ARG PB_VERSION=0.40.6
ARG TARGETARCH
RUN apk add --no-cache ca-certificates unzip wget \
 && cd /tmp \
 && ZIP="pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" \
 && BASE="https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}" \
 && wget -q "$BASE/$ZIP" "$BASE/checksums.txt" \
 && grep " $ZIP\$" checksums.txt | sha256sum -c - \
 && unzip -q "$ZIP" -d /pb \
 && rm -f "$ZIP" checksums.txt \
 && adduser -D -H -u 10001 pocketbase \
 && mkdir -p /pb/pb_data \
 && chown 10001:10001 /pb/pb_data
COPY pb/pb_migrations /pb/pb_migrations
COPY pb/pb_hooks /pb/pb_hooks
USER 10001:10001
EXPOSE 8090
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data", "--publicDir=/pb/pb_public", "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks", "--hooksWatch=false", "--automigrate=false", "--origins=https://localhost:8443"]
