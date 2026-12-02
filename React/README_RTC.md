# Interface da calculadora RTC

Interface React/Vite para a API em `../api-rtc`. Os módulos anteriores do projeto foram mantidos, mas o ponto de entrada agora abre a calculadora RTC e não inicializa Firebase.

## Executar localmente

1. Configure Java 25, as bases SQLite oficiais e inicie os dois motores e a API seguindo `../api-rtc/README.md`.
2. Com Node.js 22.22 ou superior, nesta pasta execute:

   ```powershell
   npm ci
   npm run dev
   ```

3. Acesse `http://localhost:3000`. O Vite encaminha `/api` e `/openapi.json` para `http://127.0.0.1:8090`. Para outro endereço de API em desenvolvimento, defina `RTC_API_PROXY` antes de executar o Vite. Ele é uma configuração do servidor Vite, não uma variável exposta no navegador.

Para hospedagem estática, execute `npm run build` e configure o servidor para encaminhar `/api` e `/openapi.json` à API. Alternativamente, defina `VITE_RTC_API_URL` antes do build para usar uma origem absoluta. Nesse caso configure `RTC_CORS_ALLOWED_ORIGINS` na API com a origem exata da interface. Nunca exponha diretamente os motores na internet.

## O que está disponível

As telas usam o OpenAPI publicado pela API para listar operações, parâmetros e exemplos. Há áreas para os dois regimes, bases, consultas, XML, diagnósticos e acesso a todas as operações publicadas. Os campos mais frequentes dos cálculos podem ser editados no formulário; o corpo completo permite informar grupos e situações não apresentados no formulário. É possível adicionar e remover itens. O resultado indica estados, avisos, totais disponíveis e detalhes sem recalcular tributos no navegador. A geração de XML pode receber o resultado de um cálculo integral.

Valores numéricos digitados no corpo são enviados como texto JSON original; a leitura e a formatação do resultado preservam dígitos, escala e expoentes. Os exemplos carregados do OpenAPI são apenas ponto de partida e devem ser substituídos pelos dados da operação. Um resultado parcial ou simulado precisa ser interpretado com seus avisos. O XML produzido não representa uma nota autorizada.

Comandos de verificação:

```powershell
node --test src/features/rtc/jsonExato.test.js
npx eslint src/App.jsx src/features/rtc vite.config.js
npm run build
```

Nenhum histórico fiscal é salvo pelo frontend. Ao atualizar ou fechar a página, a operação atual se perde.

O botão no canto superior direito alterna entre modo claro e escuro. A preferência fica salva no navegador ou, no aplicativo Windows, nas preferências locais do aplicativo.
