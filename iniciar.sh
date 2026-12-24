#!/usr/bin/env sh
# Compila o painel e a API e sobe tudo (Linux). Porta: PORT (padrão 3333).
set -e
cd "$(dirname "$0")"
npm --prefix web ci
npm --prefix api ci
npm --prefix web run build
npm --prefix api run build
exec node api/dist/main.js
