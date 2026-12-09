#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
source_url='https://dersp.der.sp.gov.br/WebSite/Arquivos/DadosAbertos/MalhaRodoviariaEstadual/MalhaRodoviariaEstadual/Sistema%20Rodovi%C3%A1rio%20Estadual.zip'
curl --fail --silent --show-error --location --retry 3 --max-time 120 "$source_url" --output "$tmp/der.zip"
mkdir "$tmp/der"
unzip -q "$tmp/der.zip" -d "$tmp/der"
curl --fail --silent --show-error --location --retry 3 --max-time 60 https://registry.npmjs.org/proj4/-/proj4-2.19.10.tgz --output "$tmp/proj4.tgz"
tar -xzf "$tmp/proj4.tgz" -C "$tmp" package/dist/proj4.js
node scripts/extract.cjs "$tmp/der" "$tmp/malha.js" "$tmp/package/dist/proj4.js"
node --check "$tmp/malha.js"
mv "$tmp/malha.js" dist/malha.js

