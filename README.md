# Localizador Rodoviário CGR.02

Pesquise uma rodovia e um km para localizar o ponto no mapa e abrir suas coordenadas no Google Maps. O ponto do km é estimado pela distância ao longo da geometria oficial entre o km inicial e o final do trecho.

Os traçados são derivados do [Sistema Rodoviário Estadual do DER-SP](https://dadosabertos.sp.gov.br/dataset/sistema-rodoviario-estadual), sob licença CC BY 4.0. A importação mantém os trechos ativos administrados pelo DER-SP cuja residência de conservação pertence à CGR.02 (campo `Conservado`, código `02.xx`). O recorte usa a responsabilidade pela conservação nas divisas entre regionais. Os traçados são convertidos para WGS84.

## Atualização e publicação

No GitHub, configure **Settings → Pages → Source → GitHub Actions**. O fluxo **Atualizar malha e publicar app** consulta a fonte diariamente e registra e publica as mudanças detectadas. Use **Actions → Atualizar malha e publicar app → Run workflow** para atualizar manualmente. Se a consulta ou a extração falhar, o fluxo para antes de substituir a base.

Para abrir localmente, acesse `dist/index.html`. A instalação do app requer que ele seja servido via HTTPS (ou localhost).
