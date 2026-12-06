#!/bin/sh

set -eu

wget --quiet --output-document=/dev/null "http://127.0.0.1:${API_PORT:-8080}/livez"
