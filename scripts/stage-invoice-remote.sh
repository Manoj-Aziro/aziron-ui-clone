#!/usr/bin/env bash
set -euo pipefail

HOST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INVOICE_UI_DIR="${INVOICE_UI_DIR:-${HOST_DIR}/../aziron-invoice-ui}"
INVOICE_BASE="${VITE_INVOICE_BASE:-/invoice-mf/}"
STAGED_DIR="${HOST_DIR}/invoice-mf-dist"

if [ ! -d "${INVOICE_UI_DIR}" ]; then
  echo "Invoice UI checkout not found: ${INVOICE_UI_DIR}"
  echo "Set INVOICE_UI_DIR=/path/to/aziron-invoice-ui and run again."
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  if command -v corepack >/dev/null 2>&1; then
    corepack enable
    corepack prepare pnpm@latest --activate
  else
    echo "pnpm is required, and corepack is not available to install it."
    exit 1
  fi
fi

cd "${INVOICE_UI_DIR}"

if [ -n "${GITLAB_NPM_TOKEN:-}" ]; then
  pnpm config set "//gitlab.aziro.com/api/v4/projects/74/packages/npm/:_authToken" "${GITLAB_NPM_TOKEN}"
fi

pnpm install
VITE_INVOICE_BASE="${INVOICE_BASE}" pnpm build

rm -rf "${STAGED_DIR}"
cp -R "${INVOICE_UI_DIR}/dist" "${STAGED_DIR}"

echo "Invoice remote staged at ${STAGED_DIR}"
