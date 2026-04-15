#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "==> Installing deps"
pnpm install --frozen-lockfile=false

echo "==> Typecheck"
pnpm -r typecheck

echo "==> Build (cli + vscode)"
pnpm -r build

echo "==> Packaging vsix"
cd packages/vscode
pnpm exec vsce package --no-dependencies

VSIX="$(ls -t open-to-cli-vscode-*.vsix | head -1)"
OUT="$ROOT/dist"
mkdir -p "$OUT"
mv "$VSIX" "$OUT/"

echo "==> Done: $OUT/$VSIX"
