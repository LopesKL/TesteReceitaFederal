# API RTC — implementação inicial

API Java em construção para os motores locais da Receita Federal. Encaminha requisições aos motores e preserva o resultado técnico, código HTTP e cabeçalhos de aviso e versão; não implementa cálculo tributário próprio. Cálculos bem-sucedidos têm contrato próprio com metadados e resultado do motor. A [matriz de cobertura](docs/MATRIZ_COBERTURA.md) distingue rotas testadas das demais e descreve o trabalho pendente.

## Requisitos e inicialização

São necessários JDK 25, acesso ao Maven Central na primeira compilação e os dois repositórios fornecidos ao lado desta pasta. Node.js 20 ou superior é necessário apenas para os testes HTTP e para regenerar o contrato. Nesta máquina foi preparado um JDK local em `../.tools/jdk`, sem instalação no Windows. Em cada terminal, configure `JAVA_HOME` para seu JDK 25 e acrescente `bin` ao `PATH`. Os motores leem uma base SQLite oficial: o do Simples usa os scripts do regime regular. No PowerShell, a partir da pasta que contém os três diretórios:

```powershell
Set-Location calculadora-rtc-regime-regular-main
New-Item -ItemType Directory -Force calculadora/db | Out-Null
.\mvnw.cmd flyway:migrate "-Dflyway.configFiles=flyway/flyway-pro.conf" --batch-mode --errors
Set-Location ..
New-Item -ItemType Directory -Force calculadora-rtc-simples-nacional-main/calculadora/db | Out-Null
Copy-Item calculadora-rtc-regime-regular-main/calculadora/db/calculadora-pro.db calculadora-rtc-simples-nacional-main/calculadora/db/calculadora-pro.db
```

Inicie em terminais separados, a partir da pasta de cada repositório:

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=offline"
```

Para usar o script automatizado de integração, gere antes o JAR de cada motor na raiz do respectivo repositório:

```powershell
.\mvnw.cmd package -DskipTests --batch-mode
```

Repita o comando nos dois repositórios. A opção `-DskipTests` apenas prepara os JARs; execute os testes dos motores separadamente quando desejar verificá-los.

O regular usa `http://localhost:8080/api` e o Simples `http://localhost:8082/api`. Na pasta `api-rtc`, use o Maven Wrapper para compilar o agregador e rodar a API:

```powershell
.\mvnw.cmd clean verify
java -jar gateway/web-api/target/web-api-0.1.0-SNAPSHOT.jar
```

API em `http://localhost:8090`; Swagger em `/swagger-ui.html` e contrato exportável em `/openapi.json`. Esse arquivo incorpora os modelos e descrições dos OpenAPI dos dois motores, com nomes separados para evitar colisões. O `/v3/api-docs` gerado automaticamente pelo Spring reflete os parâmetros internos de encaminhamento e **não é o contrato recomendado para o cliente**. Após atualizar os motores, com ambos em execução, regenere o contrato e a matriz com `node scripts/gerar-openapi.js` e recompile a API. Configure `RTC_REGULAR_URL`, `RTC_SIMPLES_URL` e `PORT` para mudar endereços e porta. Restrinja a rede dos motores internos.

Para reproduzir as comparações HTTP, inicie os três serviços e execute `node tests/integration-tests/comparar-motores.js` a partir de `api-rtc`. Os testes enviam exemplos às rotas públicas e diretamente aos motores e comparam status, resposta e cabeçalhos relevantes. A validação executada cobriu cálculo regular válido, simulado, parcial e rejeitado; Simples não assistido válido e inválido; bases NF-e e NFS-e; NCM, atividades, erros e XML válido e inválido. Também passaram 84 testes selecionados do motor regular, 81 do Simples e o teste do adapter.

No Windows, com os três JARs compilados, as bases geradas e as dependências de teste instaladas com `npm ci --ignore-scripts`, `pwsh -File scripts/testar-integracao.ps1` executa as comparações automaticamente: verifica se as portas estão livres, inicia os serviços em segundo plano, compara também os status offline e a indisponibilidade do Simples, valida os diagnósticos contra o OpenAPI e encerra os processos criados. Os logs ficam em `target/integracao-logs`. Em Windows PowerShell use `powershell -File scripts/testar-integracao.ps1`. Configure `JAVA_HOME` antes de executar.

Para conferir se os exemplos publicados estão de acordo com os esquemas OpenAPI 3.1, execute `npm ci --ignore-scripts` e `npm run test:openapi` dentro de `api-rtc`. A suíte integrada valida também respostas HTTP reais contra os esquemas publicados. Os exemplos em [exemplos-respostas.json](docs/exemplos-respostas.json) foram capturados de chamadas sintéticas comparadas aos motores locais; incluem cálculo simulado e parcial, itens `NAO_IMPLEMENTADO` nos dois regimes, Simples, bases, NCM e XML. Para atualizá-los após alterar os motores ou a base, execute o script de integração com `-AtualizarExemplos`, depois rode `node scripts/corrigir-openapi.js` e revise as diferenças antes de recompilar. O gerador corrige incompatibilidades confirmadas dos contratos de origem em listas, campos anuláveis, decimais observados, URIs relativas e opções da base de NFS-e; essas correções também são aplicadas quando o contrato é regenerado.

Para clientes, os contratos são específicos de cada motor: o fluxo clássico do Simples está obsoleto na versão recebida; consulte também o não assistido. Os endpoints de cálculo devolvem `{ "metadados": { ... }, "resultado": { ... } }` em respostas de sucesso. `metadados` preserva o identificador informado, data, regime, modalidade, sinalização de simulação e itens não calculados e, quando fornecidas pelo motor, versões e aviso de dados simulados. O campo `resultado` mantém a resposta técnica original, inclusive estados, erros por item, totais e memória. Para gerar XML, envie somente o campo `resultado` do cálculo integral. Respostas de erro HTTP são devolvidas no formato do motor. Na observabilidade um HTTP 200 pode conter itens inconsistentes ou não calculados, e os totais incluem somente itens calculados. O esquema de entrada dessa modalidade permite valores fiscais inválidos nos itens para que o motor possa informar os erros individuais; isso não dispensa as validações feitas pelo motor e tipos JSON incompatíveis ainda podem ser rejeitados. Preserve os decimais e exiba os avisos, estados e versões retornados. Exemplos completos de requisição constam no OpenAPI e no teste de integração. `/api/v1/meta/versoes` consulta os dois motores e informa sua disponibilidade individual; `/api/v1/meta/capacidades` detalha capacidades disponíveis, planejadas ou fora do escopo, sem consultar a saúde dos motores. O estado da capacidade não substitui o estado retornado em cada item pelo motor.

Toda resposta traz `X-Correlation-ID`, independente do identificador fiscal da operação. O cliente pode enviar esse cabeçalho com até 128 caracteres ASCII (letras, números, `.`, `_`, `:` ou `-`); quando ausente ou inválido, a API gera um UUID. Esse identificador não altera o corpo nem é registrado pela API.

Para um frontend em outra origem, defina `RTC_CORS_ALLOWED_ORIGINS` com as origens autorizadas separadas por vírgulas, por exemplo `http://localhost:5173`. Por padrão, nenhuma origem é autorizada; o caractere curinga `*` não é aceito. A configuração libera GET/POST e expõe ao navegador os cabeçalhos de correlação, aviso de simulação e versão. A suíte integrada usa uma origem local de teste e verifica também a rejeição de outra origem.

## Situação da integração

O agregador Maven contém `domain/core`, `application/contracts`, `application/use-cases`, `infrastructure/rtc-adapters` e `gateway/web-api`. Os cálculos dos dois regimes, as bases, os catálogos e o XML usam portas específicas na camada de aplicação e um adapter HTTP comum; capacidades auxiliares ainda usam encaminhamento genérico. As entradas fiscais e o campo `resultado` seguem os modelos dos motores, descritos no OpenAPI exportado.

Os corpos JSON/XML preservam números decimais, estados, erros por item e avisos. Os links `type` dos erros catalogados na observabilidade são adaptados para `/api/v1/erros/{regular ou simples}`, sem alterar os valores fiscais ou outros campos. Por enquanto o cliente precisa seguir o contrato específico de cada motor. Consulte [matriz](docs/MATRIZ_COBERTURA.md) antes de integrar. `/api/v1/health` informa apenas que o processo da nova API respondeu; não verifica motores ou banco. Falhas de conexão com os motores retornam HTTP 503. Não há banco próprio, autenticação, histórico, emissão/autorização de notas, apuração ou PDF DANFSe. Cálculos simulados e itens com erro devem ser interpretados conforme a resposta oficial, inclusive em HTTP 200.

Quando a API precisar persistir dados próprios, como histórico de simulações, o banco escolhido será **MySQL**. Essa persistência ainda não está implementada e não é necessária para calcular. Os motores oficiais continuam usando suas bases SQLite de parâmetros, conforme os perfis offline fornecidos; a API não altera nem substitui essas bases.

O arquivo de código original é fonte de verdade para vigência, simulação e validação. O Simples não calcula a alíquota efetiva a partir de RBT12. Nenhuma classificação fiscal é atribuída automaticamente a partir de NCM.
