#!/usr/bin/env bash
# ==============================================================================
# Safe online SQLite WAL backup + uploads/media archive + retention rotation
# Works both on the VPS host (via docker compose exec) and directly on local FS.
#
# Usage:
#   ./scripts/backup-sqlite.sh
#   BACKUP_DIR=/var/backups/pochta BACKUP_RETENTION_DAYS=14 ./scripts/backup-sqlite.sh
#   MODE=local STORE_SQLITE_PATH=./src/data/pochta.sqlite ./scripts/backup-sqlite.sh
# ==============================================================================
set -Eeuo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-/var/backups/pochta}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
APP_SERVICE="${APP_SERVICE:-app}"
STORE_SQLITE_PATH="${STORE_SQLITE_PATH:-/app/src/data/pochta.sqlite}"
STORE_STORAGE_DIR="${STORE_STORAGE_DIR:-/app/src/data/storage}"
MODE="${MODE:-auto}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"
TMP_REMOTE_SQLITE="/tmp/pochta-backup-${TIMESTAMP}.sqlite"
LOCAL_SQLITE="${TARGET_DIR}/pochta.sqlite"
LOCAL_UPLOADS="${TARGET_DIR}/storage.tar.gz"
CHECKSUM_FILE="${TARGET_DIR}/SHA256SUMS"

cleanup() {
  local exit_code=$?
  if [[ "${MODE_RESOLVED:-}" == "docker" ]]; then
    docker compose -f "${COMPOSE_FILE}" exec -T "${APP_SERVICE}" rm -f "${TMP_REMOTE_SQLITE}" >/dev/null 2>&1 || true
  fi
  if [[ "${exit_code}" -ne 0 && -d "${TARGET_DIR}" ]]; then
    rm -rf "${TARGET_DIR}"
  fi
  exit "${exit_code}"
}
trap cleanup EXIT

if ! [[ "${BACKUP_RETENTION_DAYS}" =~ ^[0-9]+$ ]]; then
  echo "ERROR: BACKUP_RETENTION_DAYS must be a non-negative integer" >&2
  exit 1
fi

mkdir -p "${TARGET_DIR}"

if [[ "${MODE}" == "local" ]]; then
  MODE_RESOLVED="local"
elif [[ "${MODE}" == "docker" ]]; then
  MODE_RESOLVED="docker"
else
  if command -v docker >/dev/null 2>&1 && [[ -f "${COMPOSE_FILE}" ]] && docker compose -f "${COMPOSE_FILE}" ps --status running "${APP_SERVICE}" >/dev/null 2>&1; then
    MODE_RESOLVED="docker"
  else
    MODE_RESOLVED="local"
  fi
fi

echo "[backup] Mode: ${MODE_RESOLVED} | Target: ${TARGET_DIR}"

if [[ "${MODE_RESOLVED}" == "docker" ]]; then
  # Online consistent backup inside the running container (safe during WAL writes, mode 0600)
  docker compose -f "${COMPOSE_FILE}" exec -T "${APP_SERVICE}" \
    sh -c 'umask 077 && sqlite3 "$1" ".timeout 5000" ".backup '\''$2'\''"' _ "${STORE_SQLITE_PATH}" "${TMP_REMOTE_SQLITE}"

  INTEGRITY="$(docker compose -f "${COMPOSE_FILE}" exec -T "${APP_SERVICE}" \
    sqlite3 "${TMP_REMOTE_SQLITE}" "PRAGMA integrity_check;" | tr -d '\r\n')"
  if [[ "${INTEGRITY}" != "ok" ]]; then
    echo "ERROR: SQLite integrity check failed: ${INTEGRITY}" >&2
    exit 1
  fi

  docker compose -f "${COMPOSE_FILE}" exec -T "${APP_SERVICE}" \
    cat "${TMP_REMOTE_SQLITE}" > "${LOCAL_SQLITE}"
  gzip -9 "${LOCAL_SQLITE}"

  # Archive uploads & media directories (if present)
  docker compose -f "${COMPOSE_FILE}" exec -T "${APP_SERVICE}" \
    sh -c 'if [ -d "$1" ]; then tar -czf - -C "$1" .; fi' _ "${STORE_STORAGE_DIR}" > "${LOCAL_UPLOADS}"
  if [[ ! -s "${LOCAL_UPLOADS}" ]]; then
    rm -f "${LOCAL_UPLOADS}"
  fi
else
  if [[ ! -f "${STORE_SQLITE_PATH}" ]]; then
    echo "ERROR: SQLite database not found at ${STORE_SQLITE_PATH}" >&2
    exit 1
  fi
  command -v sqlite3 >/dev/null 2>&1 || {
    echo "ERROR: sqlite3 CLI is required for local backups" >&2
    exit 1
  }

  sqlite3 "${STORE_SQLITE_PATH}" ".timeout 5000" ".backup '${LOCAL_SQLITE}'"
  INTEGRITY="$(sqlite3 "${LOCAL_SQLITE}" "PRAGMA integrity_check;" | tr -d '\r\n')"
  if [[ "${INTEGRITY}" != "ok" ]]; then
    echo "ERROR: SQLite integrity check failed: ${INTEGRITY}" >&2
    exit 1
  fi
  gzip -9 "${LOCAL_SQLITE}"

  if [[ -d "${STORE_STORAGE_DIR}" ]]; then
    tar -czf "${LOCAL_UPLOADS}" -C "${STORE_STORAGE_DIR}" .
  fi
fi

# Generate integrity checksums
(
  cd "${TARGET_DIR}"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum ./*.gz > "$(basename "${CHECKSUM_FILE}")"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 ./*.gz > "$(basename "${CHECKSUM_FILE}")"
  fi
)

# Rotate expired backup directories
if [[ "${BACKUP_RETENTION_DAYS}" -gt 0 ]]; then
  find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime +"${BACKUP_RETENTION_DAYS}" -exec rm -rf {} +
fi

echo "[backup] Completed successfully:"
ls -lh "${TARGET_DIR}"
