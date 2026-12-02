# Matriz de cobertura

Inventário gerado a partir do OpenAPI dos motores locais: regular 1.7.3 e Simples 1.0.2; base V0074. As pastas fornecidas não contêm metadados Git. O teste comparativo é `tests/integration-tests/comparar-motores.js`; os casos marcados com teste são apenas os exercitados, não todos os cenários possíveis.

| Motor e rota oficial | Rota pública `/api/v1` | Verificação |
| --- | --- | --- |
| Regular GET /calculadora/xml/validate | /api/v1/documentos/xml/tipos/validar | Comparação HTTP aprovada |
| Regular POST /calculadora/xml/validate | /api/v1/documentos/xml/validar | Comparação HTTP aprovada |
| Regular GET /calculadora/xml/generate | /api/v1/documentos/xml/tipos/gerar | Comparação HTTP aprovada |
| Regular POST /calculadora/xml/generate | /api/v1/documentos/xml/gerar | Comparação HTTP aprovada |
| Regular POST /calculadora/regime-geral | /api/v1/calculos/regime-regular | Comparação HTTP aprovada |
| Regular POST /calculadora/pedagio | /api/v1/calculos/pedagio | Comparação HTTP aprovada |
| Regular POST /calculadora/observabilidade/regime-geral | /api/v1/calculos/regime-regular/observabilidade | Comparação HTTP aprovada |
| Regular POST /calculadora/nfse/indicador-operacao/validate | /api/v1/nfse/validar-indicador-operacao | Comparação HTTP aprovada |
| Regular POST /calculadora/nfse/base-calculo | /api/v1/nfse/base-calculo | Comparação HTTP aprovada |
| Regular POST /calculadora/base-calculo/is-mercadorias | /api/v1/bases/is-mercadorias | Comparação HTTP aprovada |
| Regular POST /calculadora/base-calculo/cbs-ibs-mercadorias | /api/v1/bases/cbs-ibs-mercadorias | Comparação HTTP aprovada |
| Regular POST /calculadora/base-calculo/base-calculo-unificada | /api/v1/bases/nfe-nfce | Comparação HTTP aprovada |
| Regular POST /calculadora/base-calculo/base-calculo-unificada-nfse | /api/v1/bases/nfse | Comparação HTTP aprovada |
| Regular GET /versao/status | /api/v1/meta/versoes/regular/status | Comparação HTTP aprovada com serviço online indisponível |
| Regular GET /calculadora/observabilidade/erros | /api/v1/erros/regular | Comparação HTTP aprovada |
| Regular GET /calculadora/nfse/situacoes-classificacoes-tributarias | /api/v1/nfse/situacoes-classificacoes-tributarias | Comparação HTTP aprovada |
| Regular GET /calculadora/nfse/local-operacao | /api/v1/nfse/local-operacao | Comparação HTTP aprovada |
| Regular GET /calculadora/nfse/locais-incidencia | /api/v1/nfse/locais-incidencia | Comparação HTTP aprovada |
| Regular GET /calculadora/nfse/locais-fornecimento | /api/v1/nfse/locais-fornecimento | Comparação HTTP aprovada |
| Regular GET /calculadora/nfse/indicador-operacao | /api/v1/nfse/indicador-operacao | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/versao | /api/v1/catalogos/dados-abertos/versao | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/ufs | /api/v1/catalogos/dados-abertos/ufs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/ufs/municipios | /api/v1/catalogos/dados-abertos/ufs/municipios | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/transferencias-ibs | /api/v1/catalogos/dados-abertos/transferencias-ibs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/transferencias-cbs | /api/v1/catalogos/dados-abertos/transferencias-cbs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/situacoes-tributarias/is | /api/v1/catalogos/dados-abertos/situacoes-tributarias/is | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/situacoes-tributarias/imposto-seletivo | /api/v1/catalogos/dados-abertos/situacoes-tributarias/imposto-seletivo | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/situacoes-tributarias/cbs-ibs | /api/v1/catalogos/dados-abertos/situacoes-tributarias/cbs-ibs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/redutores-compra-governamental | /api/v1/catalogos/dados-abertos/redutores-compra-governamental | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/nomenclatura/{siglaDfe}/{cClassTrib} | /api/v1/catalogos/dados-abertos/nomenclatura/{siglaDfe}/{cClassTrib} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/ncm | /api/v1/catalogos/dados-abertos/ncm | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/ncm/vigentes | /api/v1/catalogos/dados-abertos/ncm/vigentes | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/nbs | /api/v1/catalogos/dados-abertos/nbs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/nbs/lista | /api/v1/catalogos/dados-abertos/nbs/lista | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/nbs-aplicaveis | /api/v1/catalogos/dados-abertos/nbs-aplicaveis | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/fundamentacoes-legais | /api/v1/catalogos/dados-abertos/fundamentacoes-legais | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/dfe/grupos | /api/v1/catalogos/dados-abertos/dfe/grupos | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/{idSituacaoTributaria} | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/{idSituacaoTributaria} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/ncm-aplicavel | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/ncm-aplicavel | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/nbs | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/nbs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/nbs-aplicavel | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/nbs-aplicavel | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/is/class-trib/{cClassTrib} | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/is/class-trib/{cClassTrib} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/imposto-seletivo | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo/{cst} | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/imposto-seletivo/{cst} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/cbs-ibs | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{siglaDfe}/{cClassTrib} | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/cbs-ibs/{siglaDfe}/{cClassTrib} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{cst} | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/cbs-ibs/{cst} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/por-atores | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/cbs-ibs/por-atores | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/{cClassTrib} | /api/v1/catalogos/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/{cClassTrib} | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/ator/grupos | /api/v1/catalogos/dados-abertos/ator/grupos | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/aliquota-uniao | /api/v1/catalogos/dados-abertos/aliquota-uniao | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/aliquota-uf | /api/v1/catalogos/dados-abertos/aliquota-uf | Comparação HTTP aprovada |
| Regular GET /calculadora/dados-abertos/aliquota-municipio | /api/v1/catalogos/dados-abertos/aliquota-municipio | Comparação HTTP aprovada |
| Simples POST /calculadora/observabilidade/simples-nacional | /api/v1/calculos/simples-nacional | Comparação HTTP aprovada, incluindo arredondamento |
| Simples POST /calculadora/observabilidade/simples-nacional/nao-assistido | /api/v1/calculos/simples-nacional/nao-assistido | Comparação HTTP aprovada |
| Simples GET /versao | /api/v1/meta/versoes/simples | Comparação HTTP aprovada |
| Simples GET /versao/status | /api/v1/meta/versoes/simples/status | Comparação HTTP aprovada com serviço online indisponível |
| Simples GET /calculadora/simples-nacional/atividades | /api/v1/simples/atividades | Comparação HTTP aprovada |
| Simples GET /calculadora/simples-nacional/atividades/{codigo} | /api/v1/simples/atividades/{codigo} | Comparação HTTP aprovada |
| Simples GET /calculadora/observabilidade/simples-nacional/erros | /api/v1/erros/simples | Comparação HTTP aprovada |

Além das rotas OpenAPI, o código regular possui `GET /calculadora/download/url`, oculto do OpenAPI e destinado ao download do aplicativo oficial; não é exposto pela API fiscal. Os atalhos de catálogo também existem sob `/api/v1/catalogos/{tipo}`; o teste cobre `/catalogos/ncm`. As consultas de versão individuais também são agregadas em `/api/v1/meta/versoes`. Os dois endpoints de status foram comparados no cenário de serviço online indisponível; a comparação com serviço online disponível não foi exercitada. O cálculo clássico do Simples é obsoleto no código oficial; prefira o fluxo não assistido conforme a necessidade.

Recursos não implementados pelos motores ou somente no roadmap não são inventados. Apuração, autorização fiscal, PGDAS-D e PDF DANFSe ficam fora do escopo. As bases são SQLite dos motores; MySQL está reservado para eventual persistência própria.
