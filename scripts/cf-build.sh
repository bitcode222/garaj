#!/usr/bin/env bash
# Puts the shop's app and the storefront into one folder for the Cloudflare Worker. The storefront lives in
# public/service/, so the static export already carries it at /service/.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
rm -rf cloudflare/dist
cp -R out cloudflare/dist
