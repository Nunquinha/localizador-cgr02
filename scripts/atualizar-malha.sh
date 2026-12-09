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
artesp_url='https://dadosabertos.artesp.sp.gov.br/api/3/action/datastore_search?resource_id=a7c33882-18a4-4c8c-9b17-5535783c6131&limit=5000&fields=RODOVIA,KM_INICIAL,KM_FINAL,ADMINISTRACAO,CONCESSIONARIA'
curl --fail --silent --show-error --location --retry 3 --max-time 60 "$artesp_url" --output "$tmp/artesp.json"
node scripts/extract.cjs "$tmp/der" "$tmp/malha.js" "$tmp/package/dist/proj4.js" "$tmp/artesp.json"
node --check "$tmp/malha.js"
mv "$tmp/malha.js" dist/malha.js
