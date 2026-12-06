#!/bin/sh

set -eu

api_image="${API_IMAGE:-knowledge-os-api:local}"
smoke_suffix="$$"
smoke_network="knowledge-os-api-smoke-${smoke_suffix}"
postgres_container="knowledge-os-postgres-smoke-${smoke_suffix}"
api_container="knowledge-os-api-smoke-${smoke_suffix}"
smoke_password="smoke-not-a-secret"

cleanup() {
    docker rm --force "$api_container" >/dev/null 2>&1 || true
    docker rm --force "$postgres_container" >/dev/null 2>&1 || true
    docker network rm "$smoke_network" >/dev/null 2>&1 || true
}

trap cleanup EXIT INT TERM

docker network create "$smoke_network" >/dev/null
docker run --detach \
    --name "$postgres_container" \
    --network "$smoke_network" \
    --env POSTGRES_DB=knowledge_os \
    --env POSTGRES_USER=knowledge_os \
    --env POSTGRES_PASSWORD="$smoke_password" \
    postgres:18.4-alpine >/dev/null

attempt=0
until docker exec "$postgres_container" pg_isready --username knowledge_os --dbname knowledge_os >/dev/null 2>&1; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 30 ]; then
        docker logs "$postgres_container"
        exit 1
    fi
    sleep 1
done

docker run --detach \
    --name "$api_container" \
    --network "$smoke_network" \
    --env DB_URL="jdbc:postgresql://${postgres_container}:5432/knowledge_os" \
    --env DB_USERNAME=knowledge_os \
    --env DB_PASSWORD="$smoke_password" \
    --env GITHUB_OAUTH_CLIENT_ID=local-public-preview \
    --env GITHUB_OAUTH_CLIENT_SECRET=local-public-preview \
    --env GITHUB_OWNER_ID=0 \
    --env GITHUB_OAUTH_REDIRECT_URI=http://localhost:3000/login/oauth2/code/github \
    --env APP_BASE_URL=http://localhost:3000 \
    --env SESSION_COOKIE_SECURE=false \
    "$api_image" >/dev/null

attempt=0
until docker exec "$api_container" wget --quiet --output-document=/dev/null \
    http://127.0.0.1:8080/readyz >/dev/null 2>&1; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 60 ]; then
        docker logs "$api_container"
        exit 1
    fi
    sleep 1
done

docker exec "$api_container" wget --quiet --output-document=- http://127.0.0.1:8080/livez
docker exec "$api_container" wget --quiet --output-document=- http://127.0.0.1:8080/readyz

configured_user="$(docker image inspect --format '{{.Config.User}}' "$api_image")"
test "$configured_user" = "10001:10001"

docker run --rm --entrypoint sh "$api_image" -c \
    'test ! -e /app/.env && test ! -e /app/src && test ! -e /app/.git && test ! -e /workspace'

for forbidden_value in "$smoke_password" local-public-preview; do
    if docker history --no-trunc "$api_image" | grep --fixed-strings "$forbidden_value" >/dev/null; then
        echo "Runtime-only value was found in image history" >&2
        exit 1
    fi

    if docker logs "$api_container" 2>&1 | grep --fixed-strings "$forbidden_value" >/dev/null; then
        echo "Runtime-only value was found in container logs" >&2
        exit 1
    fi
done

docker stop --time 15 "$api_container" >/dev/null
api_exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$api_container")"
test "$api_exit_code" = "0" || test "$api_exit_code" = "143"
docker logs "$api_container" 2>&1 | grep --fixed-strings "Shutdown completed" >/dev/null
