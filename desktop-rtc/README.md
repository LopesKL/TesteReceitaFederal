# Aplicativo Windows da Calculadora RTC

O aplicativo usa Electron para mostrar a interface e inicia a API e os dois motores em portas locais escolhidas automaticamente. O Java e as bases SQLite oficiais são distribuídos junto com o aplicativo; o cálculo não precisa de Node, Java ou MySQL instalados pelo usuário.

## Gerar a pasta portátil

Com os JARs e bases dos dois motores, a API e o JDK local já preparados conforme `../api-rtc/README.md`, execute:

```powershell
npm ci
npm run package:windows
```

Caso a instalação não tenha executado o instalador do binário Electron, execute `node node_modules/electron/install.js` e repita o empacotamento. O comando recompila a interface React e cria `../entrega-windows/atualizacao-tema/Calculadora RTC-win32-x64/`. Abra o arquivo `Calculadora RTC.exe` dentro dessa pasta. Toda a pasta é necessária para executar ou distribuir a aplicação.

O empacotador usa o Java local em `../.tools/jdk/jdk-25.0.5.1+2` e grava a versão atualizada em `../entrega-windows/atualizacao-tema`. Configure essa instalação ou adapte o caminho no script se for construir em outra máquina. São necessários Windows 64 bits e acesso à internet para instalar as dependências na primeira compilação.

Os serviços são encerrados no fechamento normal da janela. O aplicativo não salva histórico de cálculos. Os motores usam a base incluída, e verificações remotas de versão ficam desativadas na distribuição portátil.

## Instalador Windows

Com os JARs, as bases e o JDK preparados, instale as dependências do React e do desktop e execute, nesta pasta:

```powershell
npm ci
npm run installer:windows
```

O instalador x64 é gerado em `../entrega-windows/instalador/`. Esta compilação inicial não possui assinatura nem atualizações automáticas e pode ser bloqueada pelo Windows. A instalação ou atualização não substitui a revisão das licenças dos componentes.

## Publicar versões com atualização automática

Para habilitar a atualização são necessários um endereço HTTPS sob controle do responsável pela distribuição e um certificado de assinatura de código confiável, configurado conforme a documentação de assinatura do electron-builder. O nome do publicador deve corresponder ao nome no certificado. Configure os dois valores antes de gerar **cada** versão de distribuição:

```powershell
$env:RTC_UPDATE_URL = 'https://seu-servidor.example/atualizacoes/'
$env:RTC_PUBLISHER_NAME = 'Nome do titular no certificado'
npm run installer:windows
```

O build com endereço configurado exige assinatura; sem certificado, ele falha. Use o mecanismo de assinatura do electron-builder apropriado ao certificado, sem incluir senhas ou chaves no repositório. O aplicativo consulta atualizações após iniciar e a cada seis horas, pergunta antes de baixar e novamente antes de fechar para instalar. A assinatura do instalador baixado é verificada pelo electron-updater contra o publicador configurado.

Para cada versão, aumente `version` em `package.json` e atualize o lockfile, reconstrua os JARs e bases quando necessário, gere o instalador assinado, teste-o em uma máquina Windows e publique os arquivos gerados pelo electron-builder no endereço configurado. Publique o `latest.yml` por último, após o instalador e o arquivo `.blockmap`. A primeira versão entregue precisa ter sido compilada com o endereço e publicador corretos: alterar essas variáveis depois não modifica instalações existentes. Não publique credenciais no aplicativo nem use um certificado de teste para distribuição pública.

Antes da distribuição, verifique os avisos e licenças de todos os componentes, além dos arquivos dos motores, Electron e Java já incluídos. Um ciclo real de atualização requer duas versões assinadas e um servidor configurado; ele não é validado apenas pela geração do instalador.
