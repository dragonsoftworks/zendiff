#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:8080}"

psql "$DATABASE_URL" -At -f warm-skus.sql | while read -r sku; do
  curl -fsS "${BASE_URL}/api/catalog/${sku}" > /dev/null
done
echo "catalog cache warmed"
