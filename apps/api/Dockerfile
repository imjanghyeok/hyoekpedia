FROM eclipse-temurin:21-jdk-alpine@sha256:6ea5548706b60ac0a602eaf48af74792cbab012d90e811ca8db6184b16b5c3d6 AS build

WORKDIR /workspace

COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod 0555 gradlew

COPY src ./src
RUN ./gradlew bootJar --no-daemon \
    && jar_file="$(find build/libs -maxdepth 1 -type f -name '*.jar' ! -name '*-plain.jar' -print -quit)" \
    && test -n "$jar_file" \
    && cp "$jar_file" /workspace/knowledge-os-api.jar

FROM eclipse-temurin:21-jre-alpine@sha256:974b08960c5d96694c780e65b2d5705268ab1e1ca1a0dd0caf4ba6c3fe34d699 AS runtime

LABEL org.opencontainers.image.title="Knowledge OS API"

WORKDIR /app

RUN addgroup -S -g 10001 knowledgeos \
    && adduser -S -D -H -u 10001 -G knowledgeos knowledgeos

COPY --chown=10001:10001 LICENSE /app/LICENSE
COPY --from=build --chown=10001:10001 /workspace/knowledge-os-api.jar /app/knowledge-os-api.jar
COPY --chown=10001:10001 docker-healthcheck.sh /app/docker-healthcheck.sh
COPY --chown=10001:10001 owner-password-hash.sh /app/owner-password-hash
RUN chmod 0555 /app/docker-healthcheck.sh /app/owner-password-hash

ENV API_PORT=8080

USER 10001:10001
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=6 \
    CMD ["/app/docker-healthcheck.sh"]

ENTRYPOINT ["java", "-jar", "/app/knowledge-os-api.jar"]
