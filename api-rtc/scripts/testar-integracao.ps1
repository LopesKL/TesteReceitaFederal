<#
.SYNOPSIS
Executa as comparações HTTP com os dois motores locais e encerra os serviços criados.
.DESCRIPTION
Requer os três JARs compilados, as bases SQLite oficiais geradas, JDK 25 e Node.js 20+.
As portas 8080, 8082 e 8090 devem estar livres. O comparador de versões dos
motores aponta para uma porta local indisponível durante o teste, para evitar
dependência de uma instalação online e exercitar o comportamento offline.
#>
[CmdletBinding()]
param(
    [string] $DiretorioProjeto = (Split-Path -Parent $PSScriptRoot),
    [int] $TempoInicializacaoSegundos = 60,
    [switch] $AtualizarExemplos
)

$ErrorActionPreference = 'Stop'
$raizApi = (Resolve-Path -LiteralPath $DiretorioProjeto).Path
$raizProjeto = Split-Path -Parent $raizApi
$regular = Join-Path $raizProjeto 'calculadora-rtc-regime-regular-main'
$simples = Join-Path $raizProjeto 'calculadora-rtc-simples-nacional-main'
$logs = Join-Path $raizApi 'target/integracao-logs'

if (-not $env:JAVA_HOME) { throw 'Defina JAVA_HOME para o JDK 25 antes de executar.' }
$java = Join-Path $env:JAVA_HOME 'bin/java.exe'
if (-not (Test-Path -LiteralPath $java -PathType Leaf)) { throw "Java não encontrado: $java" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 20 ou superior não encontrado no PATH.' }
foreach ($arquivo in @(
    (Join-Path $regular 'target/api-regime-geral.jar'),
    (Join-Path $simples 'target/api-simples-nacional.jar'),
    (Join-Path $raizApi 'gateway/web-api/target/web-api-0.1.0-SNAPSHOT.jar'),
    (Join-Path $regular 'calculadora/db/calculadora-pro.db'),
    (Join-Path $simples 'calculadora/db/calculadora-pro.db')
)) {
    if (-not (Test-Path -LiteralPath $arquivo -PathType Leaf)) { throw "Pré-requisito ausente: $arquivo. Consulte o README." }
}
foreach ($porta in 8080, 8082, 8090) {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $porta)
    try { $listener.Start() } catch { throw "Porta $porta indisponível. Encerre o serviço que a utiliza antes do teste." }
    finally { $listener.Stop() }
}

New-Item -ItemType Directory -Force -Path $logs | Out-Null
$anteriores = @{
    VERSAO_OFFLINE_URL = $env:VERSAO_OFFLINE_URL
    VERSAO_URL = $env:VERSAO_URL
    RTC_TESTAR_STATUS_OFFLINE = $env:RTC_TESTAR_STATUS_OFFLINE
    RTC_SALVAR_EXEMPLOS = $env:RTC_SALVAR_EXEMPLOS
}
$processos = @()
try {
    $env:VERSAO_OFFLINE_URL = 'http://127.0.0.1:1/versao'
    $env:VERSAO_URL = 'http://127.0.0.1:1/versao'
    $env:RTC_TESTAR_STATUS_OFFLINE = '1'
    if ($AtualizarExemplos) { $env:RTC_SALVAR_EXEMPLOS = '1' } else { $env:RTC_SALVAR_EXEMPLOS = $null }
    $servicos = @(
        @{ Nome = 'regular'; Diretorio = $regular; Jar = 'target/api-regime-geral.jar'; Url = 'http://127.0.0.1:8080/api/calculadora/dados-abertos/versao' },
        @{ Nome = 'simples'; Diretorio = $simples; Jar = 'target/api-simples-nacional.jar'; Url = 'http://127.0.0.1:8082/api/versao' },
        @{ Nome = 'api'; Diretorio = $raizApi; Jar = 'gateway/web-api/target/web-api-0.1.0-SNAPSHOT.jar'; Url = 'http://127.0.0.1:8090/api/v1/health' }
    )
    foreach ($servico in $servicos) {
        $argumentos = @('-Dspring.profiles.active=offline', '-jar', $servico.Jar, '--server.address=127.0.0.1', '--management.server.address=127.0.0.1')
        if ($servico.Nome -eq 'api') { $argumentos += '--rtc.cors.allowed-origins=http://127.0.0.1:5173' }
        $processo = Start-Process -FilePath $java -ArgumentList $argumentos -WorkingDirectory $servico.Diretorio -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $logs "$($servico.Nome).out.log") `
            -RedirectStandardError (Join-Path $logs "$($servico.Nome).err.log") -PassThru
        $processos += $processo
        $servico.Processo = $processo
    }
    $limite = [DateTime]::UtcNow.AddSeconds($TempoInicializacaoSegundos)
    foreach ($servico in $servicos) {
        $pronto = $false
        while ([DateTime]::UtcNow -lt $limite) {
            $servico.Processo.Refresh()
            if ($servico.Processo.HasExited) { throw "O serviço $($servico.Nome) terminou na inicialização. Veja os logs em $logs." }
            try {
                $resposta = Invoke-WebRequest -Uri $servico.Url -TimeoutSec 2 -UseBasicParsing
                if ($resposta.StatusCode -eq 200) { $pronto = $true; break }
            } catch { Start-Sleep -Milliseconds 500 }
        }
        if (-not $pronto) { throw "O serviço $($servico.Nome) não respondeu em $TempoInicializacaoSegundos segundos. Veja os logs em $logs." }
    }
    & node (Join-Path $raizApi 'tests/integration-tests/comparar-motores.js')
    if ($LASTEXITCODE -ne 0) { throw "Comparações HTTP falharam (código $LASTEXITCODE)." }
    & node (Join-Path $raizApi 'tests/integration-tests/validar-contrato-http.js')
    if ($LASTEXITCODE -ne 0) { throw "Validação do contrato HTTP falhou (código $LASTEXITCODE)." }
    & node (Join-Path $raizApi 'tests/integration-tests/validar-diagnosticos.js')
    if ($LASTEXITCODE -ne 0) { throw "Validação dos diagnósticos falhou (código $LASTEXITCODE). Execute npm ci --ignore-scripts." }
    # Confirma a resposta 503 e a saúde parcial sem depender de serviço externo.
    $processoSimples = ($servicos | Where-Object Nome -eq 'simples').Processo
    $processoSimples.Kill()
    $processoSimples.WaitForExit()
    & node (Join-Path $raizApi 'tests/integration-tests/validar-diagnosticos.js') --simples-indisponivel
    if ($LASTEXITCODE -ne 0) { throw "Validação de indisponibilidade falhou (código $LASTEXITCODE)." }
    Write-Host 'Comparações HTTP concluídas com sucesso.'
} finally {
    foreach ($processo in $processos) {
        try {
            $processo.Refresh()
            if (-not $processo.HasExited) { $processo.Kill(); $processo.WaitForExit() }
        } catch { Write-Warning "Não foi possível encerrar o processo de teste $($processo.Id): $_" }
    }
    $env:VERSAO_OFFLINE_URL = $anteriores.VERSAO_OFFLINE_URL
    $env:VERSAO_URL = $anteriores.VERSAO_URL
    $env:RTC_TESTAR_STATUS_OFFLINE = $anteriores.RTC_TESTAR_STATUS_OFFLINE
    $env:RTC_SALVAR_EXEMPLOS = $anteriores.RTC_SALVAR_EXEMPLOS
}
