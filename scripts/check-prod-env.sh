#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
errors=()

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing env file: $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

value_of() {
  local name="$1"
  printf '%s' "${!name:-}"
}

fail() {
  errors+=("$1")
}

contains_placeholder() {
  local value
  value="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"
  [[ -z "$value" || "$value" == *"replace-with"* || "$value" == *"example.com"* || "$value" == "123456" || "$value" == "flowops" || "$value" == "minioadmin" ]]
}

require_real_value() {
  local name="$1"
  local min_length="${2:-1}"
  local value
  value="$(value_of "$name")"
  if contains_placeholder "$value" || (( ${#value} < min_length )); then
    fail "$name must be replaced with a production value of at least $min_length characters"
  fi
}

require_equals() {
  local name="$1"
  local expected="$2"
  local value
  value="$(value_of "$name")"
  if [[ "$value" != "$expected" ]]; then
    fail "$name must be $expected"
  fi
}

require_https_url() {
  local name="$1"
  local value
  value="$(value_of "$name")"
  if contains_placeholder "$value" || [[ "$value" != https://* ]]; then
    fail "$name must be a production https:// URL"
  fi
}

require_https_origin() {
  local name="$1"
  local value authority
  value="$(value_of "$name")"
  authority="${value#https://}"
  authority="${authority%/}"
  if contains_placeholder "$value" \
    || [[ "$value" != https://* ]] \
    || [[ -z "$authority" ]] \
    || [[ "$authority" == *"/"* || "$authority" == *"?"* || "$authority" == *"#"* || "$authority" == *"@"* ]]; then
    fail "$name must be a production https:// origin without a path, query, fragment, or user info"
  fi
}

require_no_latest() {
  local name="$1"
  local value
  value="$(value_of "$name")"
  if [[ -z "$value" || "$value" == *":latest" || "$value" == "latest" ]]; then
    fail "$name must pin an explicit version, not latest"
  fi
}

require_real_value FLOWOPS_PUBLIC_HOST 4
require_real_value FLOWOPS_TLS_EMAIL 6
require_real_value FLOWOPS_POSTGRES_PASSWORD 16
require_real_value FLOWOPS_BOOTSTRAP_ADMIN_EMAIL 6
require_real_value FLOWOPS_BOOTSTRAP_ADMIN_PASSWORD 12
require_real_value FLOWOPS_BOOTSTRAP_COMPANY_NAME 2
require_real_value FLOWOPS_MINIO_ACCESS_KEY 12
require_real_value FLOWOPS_MINIO_SECRET_KEY 16
require_real_value FLOWOPS_SMOKE_EMAIL 6
require_real_value FLOWOPS_SMOKE_PASSWORD 12

require_equals FLOWOPS_RUNTIME_ENVIRONMENT production
require_equals FLOWOPS_SINGLE_INSTANCE_GUARD_ENABLED true
require_equals FLOWOPS_BOOTSTRAP_MODE bootstrap
require_equals FLOWOPS_REGISTRATION_MODE invite
require_equals FLOWOPS_PASSWORD_REQUIRE_COMPLEXITY true
require_equals FLOWOPS_FLYWAY_ENABLED true
require_equals FLOWOPS_OUTBOX_ENABLED true
require_equals FLOWOPS_OUTBOX_CONSUMER_ENABLED true
require_equals FLOWOPS_SCHEMA_COMPATIBILITY_ENABLED false
require_equals FLOWOPS_OBJECT_STORAGE_ENABLED true

require_https_url FLOWOPS_PUBLIC_API_BASE_URL
require_https_origin FLOWOPS_MINIO_EXTERNAL_URL

require_no_latest FLOWOPS_CADDY_VERSION
require_no_latest FLOWOPS_MINIO_VERSION
require_no_latest FLOWOPS_PROMETHEUS_VERSION
require_no_latest FLOWOPS_BACKUP_HELPER_IMAGE

if [[ -z "${FLOWOPS_ALLOWED_ORIGINS:-}" ]]; then
  fail "FLOWOPS_ALLOWED_ORIGINS must not be empty"
else
  IFS=',' read -r -a allowed_origins <<< "$FLOWOPS_ALLOWED_ORIGINS"
  for origin in "${allowed_origins[@]}"; do
    origin="${origin#"${origin%%[![:space:]]*}"}"
    origin="${origin%"${origin##*[![:space:]]}"}"
    if [[ "$origin" != https://* || "$origin" == *"localhost"* || "$origin" == *"127.0.0.1"* || "$origin" == *"example.com"* || "$origin" == *"*"* ]]; then
      fail "FLOWOPS_ALLOWED_ORIGINS contains a non-production origin: $origin"
    fi
  done
fi

if ! [[ "${FLOWOPS_PASSWORD_MIN_LENGTH:-0}" =~ ^[0-9]+$ ]] || (( FLOWOPS_PASSWORD_MIN_LENGTH < 12 )); then
  fail "FLOWOPS_PASSWORD_MIN_LENGTH must be at least 12"
fi

db_pool_max="${FLOWOPS_DB_POOL_MAX_SIZE:-20}"
db_pool_min="${FLOWOPS_DB_POOL_MIN_IDLE:-4}"
db_pool_connection_timeout="${FLOWOPS_DB_POOL_CONNECTION_TIMEOUT_MS:-5000}"
db_pool_validation_timeout="${FLOWOPS_DB_POOL_VALIDATION_TIMEOUT_MS:-2000}"
http_max_threads="${FLOWOPS_HTTP_MAX_THREADS:-100}"
http_min_spare_threads="${FLOWOPS_HTTP_MIN_SPARE_THREADS:-10}"
http_max_connections="${FLOWOPS_HTTP_MAX_CONNECTIONS:-4096}"

if ! [[ "$db_pool_max" =~ ^[1-9][0-9]*$ ]]; then
  fail "FLOWOPS_DB_POOL_MAX_SIZE must be a positive integer"
fi
if ! [[ "$db_pool_min" =~ ^(0|[1-9][0-9]*)$ ]]; then
  fail "FLOWOPS_DB_POOL_MIN_IDLE must be a non-negative integer"
fi
if [[ "$db_pool_max" =~ ^[1-9][0-9]*$ && "$db_pool_min" =~ ^(0|[1-9][0-9]*)$ ]] && (( db_pool_min > db_pool_max )); then
  fail "FLOWOPS_DB_POOL_MIN_IDLE must not exceed FLOWOPS_DB_POOL_MAX_SIZE"
fi
if ! [[ "$db_pool_connection_timeout" =~ ^[1-9][0-9]*$ ]]; then
  fail "FLOWOPS_DB_POOL_CONNECTION_TIMEOUT_MS must be a positive integer"
fi
if ! [[ "$db_pool_validation_timeout" =~ ^[1-9][0-9]*$ ]]; then
  fail "FLOWOPS_DB_POOL_VALIDATION_TIMEOUT_MS must be a positive integer"
fi
if [[ "$db_pool_connection_timeout" =~ ^[1-9][0-9]*$ && "$db_pool_validation_timeout" =~ ^[1-9][0-9]*$ ]] \
  && (( db_pool_validation_timeout >= db_pool_connection_timeout )); then
  fail "FLOWOPS_DB_POOL_VALIDATION_TIMEOUT_MS must be lower than FLOWOPS_DB_POOL_CONNECTION_TIMEOUT_MS"
fi
if ! [[ "$http_max_threads" =~ ^[1-9][0-9]*$ ]]; then
  fail "FLOWOPS_HTTP_MAX_THREADS must be a positive integer"
fi
if ! [[ "$http_min_spare_threads" =~ ^(0|[1-9][0-9]*)$ ]]; then
  fail "FLOWOPS_HTTP_MIN_SPARE_THREADS must be a non-negative integer"
fi
if [[ "$http_max_threads" =~ ^[1-9][0-9]*$ && "$http_min_spare_threads" =~ ^(0|[1-9][0-9]*)$ ]] \
  && (( http_min_spare_threads > http_max_threads )); then
  fail "FLOWOPS_HTTP_MIN_SPARE_THREADS must not exceed FLOWOPS_HTTP_MAX_THREADS"
fi
if ! [[ "$http_max_connections" =~ ^[1-9][0-9]*$ ]]; then
  fail "FLOWOPS_HTTP_MAX_CONNECTIONS must be a positive integer"
elif [[ "$http_max_threads" =~ ^[1-9][0-9]*$ ]] && (( http_max_connections < http_max_threads )); then
  fail "FLOWOPS_HTTP_MAX_CONNECTIONS must not be lower than FLOWOPS_HTTP_MAX_THREADS"
fi

if (( ${#errors[@]} > 0 )); then
  printf 'Production environment check failed:\n' >&2
  printf ' - %s\n' "${errors[@]}" >&2
  exit 1
fi

docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" config >/dev/null
echo "Production environment check passed"
