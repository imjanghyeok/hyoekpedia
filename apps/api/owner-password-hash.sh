#!/bin/sh
set -eu
# Secrets must arrive through the terminal or stdin, never arguments or environment.
jar_path="${OWNER_HASH_JAR:-/app/knowledge-os-api.jar}"
exec java -Dloader.main=com.imjanghyeog.knowledgeos.admin.cli.OwnerPasswordHash \
  -cp "$jar_path" org.springframework.boot.loader.launch.PropertiesLauncher "$@"
