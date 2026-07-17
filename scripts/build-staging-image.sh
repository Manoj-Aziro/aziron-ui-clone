#!/usr/bin/env bash
set -euo pipefail

HOST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE_NAME="${AZIRON_UI_IMAGE_NAME:-aziron-ui}"
IMAGE_TAG="${IMAGE_TAG:-staging}"
BUILD_MODE="${BUILD_MODE:-staging}"
VITE_ENV="${VITE_ENV:-stg}"
VITE_INVOICE_MFE_ENABLED="${VITE_INVOICE_MFE_ENABLED:-true}"

cd "${HOST_DIR}"

if [ ! -f "${HOST_DIR}/invoice-mf-dist/remoteEntry.js" ]; then
  echo "invoice-mf-dist/remoteEntry.js not found; staging invoice remote first."
  "${HOST_DIR}/scripts/stage-invoice-remote.sh"
fi

docker build \
  -t "${IMAGE_NAME}:${IMAGE_TAG}" \
  -f Dockerfile \
  --build-arg BUILD_MODE="${BUILD_MODE}" \
  --build-arg VITE_ENV="${VITE_ENV}" \
  --build-arg VITE_EXTERNAL_REDIRECT_ALLOWLIST="${VITE_EXTERNAL_REDIRECT_ALLOWLIST:-}" \
  --build-arg VITE_INVOICE_MFE_ENABLED="${VITE_INVOICE_MFE_ENABLED}" \
  --build-arg VITE_GOOGLE_CLIENT_ID="${VITE_GOOGLE_CLIENT_ID:-}" \
  --build-arg VITE_MICROSOFT_CLIENT_ID="${VITE_MICROSOFT_CLIENT_ID:-}" \
  --build-arg VITE_MICROSOFT_TENANT_ID="${VITE_MICROSOFT_TENANT_ID:-}" \
  .

echo "Built ${IMAGE_NAME}:${IMAGE_TAG} with invoice MFE enabled=${VITE_INVOICE_MFE_ENABLED}"
