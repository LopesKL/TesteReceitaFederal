# Frontend RTC

O ponto de entrada atual é a calculadora tributária. Consulte [README_RTC.md](README_RTC.md) para instalação, configuração e integração com a API. O código anterior de finanças permanece na pasta como referência.

# Fôlego · Finanças pessoais (código anterior)

Aplicação responsiva para organizar receitas, despesas, parcelamentos, cartões e investimentos. Os lançamentos iniciais são fictícios; os dados são salvos no Cloud Firestore, separados pelo identificador Firebase do usuário.

## Começar

Requisitos: Node.js 22.22 ou superior e npm 10 ou superior.

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

Antes de abrir a área financeira, configure um projeto Firebase:

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/) e cadastre um app Web em **Configurações do projeto**.
2. Habilite **Authentication → Sign-in method → Anonymous**.
3. Crie o banco em **Firestore Database**.
4. Copie os valores de configuração do app Web para as variáveis `VITE_FIREBASE_*` do arquivo `.env`.
5. Instale/entre no Firebase CLI e publique a configuração deste repositório:

   ```bash
   firebase deploy --only auth,firestore:rules
   ```

   O repositório já aponta para `meudinheiro-58324` em `.firebaserc`. Para usar outro projeto, ajuste o alias com `firebase use --add`.

6. Reinicie `npm run dev` para o Vite carregar as variáveis.

O app usa autenticação anônima do Firebase: o identificador é persistido pelo navegador e as regras deixam cada usuário ler e alterar somente seus próprios documentos. Isso mantém os dados separados, mas ainda não oferece login compartilhado entre dispositivos. Para isso, será necessário vincular um provedor de login à conta anônima. Limpar os dados do site pode apagar esse identificador e deixar a cópia na nuvem inacessível pelo navegador. Nunca coloque uma chave de conta de serviço no `.env` do frontend.

Neste checkout, o `.env` local aponta para o projeto Firebase real `meudinheiro-58324`; usar `npm run dev` vai autenticar e gravar/migrar dados nesse projeto. O arquivo `.env` é ignorado pelo Git. Para desenvolvimento isolado, configure o Firebase Emulator Suite antes de abrir o app.

Na primeira conexão, uma cópia válida dos dados antigos da chave `financeiro-pessoal:state:v1` do `localStorage` é migrada para o usuário Firebase; quando não há dados antigos, o Firestore recebe os dados fictícios iniciais. A cópia local antiga só é removida depois que todas as gravações em lotes e a confirmação de migração terminam. Se já houver dados na nuvem, eles têm precedência e a cópia local antiga é preservada em uma chave de backup por UID, sem sobrescrever a nuvem. Alterações pendentes de sincronização também ficam em uma fila local temporária e são mescladas com a versão da nuvem na próxima conexão.

Comandos disponíveis:

```bash
npm run dev      # servidor local
npm run build    # build de produção
npm run preview  # visualizar o build
npm run lint     # verificar o código com ESLint
```

## O que está incluído

- Visão mensal com saldo atual, sobra prevista e próximos vencimentos.
- Cadastro de receitas, despesas avulsas e recorrentes, pagamentos parciais e ajuste de faturas.
- Parcelamentos distribuídos nos meses seguintes, com registro de pagamentos.
- Contas, cartões, transferências entre contas e categorias com orçamentos.
- Aplicações, aportes, resgates e atualização manual de saldo.
- Planejamento de 12 meses e exportação de lançamentos em CSV.

O protótipo não se conecta a bancos nem a cotações externas. Para restaurar os dados fictícios, use **Configurações → Restaurar dados de demonstração**.

## Estrutura financeira

```text
src/features/finance/
├── FinanceApp.jsx       # páginas, formulários e ações
├── FinanceCharts.jsx    # gráficos de caixa e categorias
├── model.js             # centavos, faturas e projeções
├── firebase.js          # inicialização do Firebase Web SDK
├── firebaseStore.js     # Auth anônimo, migração e sincronização Firestore
├── seed.js              # dados fictícios
└── finance.css          # tema responsivo
```
