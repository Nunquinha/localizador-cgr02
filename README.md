# Localizador Rodoviário CGR.02

Pesquise uma rodovia e um km para localizar o ponto no mapa e abrir suas coordenadas no Google Maps. O ponto do km é estimado pela distância ao longo da geometria oficial entre o km inicial e o final do trecho.

Os traçados são derivados do [Sistema Rodoviário Estadual do DER-SP](https://dadosabertos.sp.gov.br/dataset/sistema-rodoviario-estadual), sob licença CC BY 4.0. A busca usa os intervalos da aba Malha mesa da planilha de conservação fornecida em dezembro de 2026. O arquivo `scripts/conservacao.json` contém apenas os códigos e os intervalos de km. A importação cruza esse recorte com as geometrias ativas do DER-SP e a [malha da ARTESP](https://dadosabertos.artesp.sp.gov.br/dataset/malha-rodoviaria/resource/a7c33882-18a4-4c8c-9b17-5535783c6131) para remover trechos municipais e concedidos. No SPA 204/270, prevalece o limite de concessão do [Decreto 69.510/2025](https://www.al.sp.gov.br/repositorio/legislacao/decreto/2025/decreto-69510-30.04.2025.html). Os traçados são convertidos para WGS84. Intervalos sem geometria correspondente ficam fora do mapa.

## Atualização e publicação

No GitHub, configure **Settings → Pages → Source → GitHub Actions**. O fluxo **Atualizar malha e publicar app** consulta a fonte diariamente e registra e publica as mudanças detectadas. Use **Actions → Atualizar malha e publicar app → Run workflow** para atualizar manualmente. Se a consulta ou a extração falhar, o fluxo para antes de substituir a base.

Para abrir localmente, acesse `dist/index.html`. A instalação do app requer que ele seja servido via HTTPS (ou localhost).
