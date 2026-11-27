# ============================================================
#  Instalador - IA local para o GLPI (Help Desk)
#  Instala o Ollama, baixa o modelo de IA, libera o GLPI e testa.
#  Não precisa de administrador.
# ============================================================

# ---- CONFIGURAÇÃO (quem distribui ajusta aqui) ----
$GlpiOrigem = ''   # endereço do GLPI, sem barra no final (ex.: https://glpi.suaempresa.com.br). Vazio = pergunta na hora
$ScriptUrl  = 'https://raw.githubusercontent.com/vinigoezz/GLPI-AI-Assistant/main/src/glpi-ai-assistant.user.js'
# ---------------------------------------------------

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$OllamaUrl = 'http://localhost:11434'

function Titulo($texto) { Write-Host ''; Write-Host "== $texto ==" -ForegroundColor Cyan }
function Ok($texto)     { Write-Host "  [OK] $texto" -ForegroundColor Green }
function Aviso($texto)  { Write-Host "  [!]  $texto" -ForegroundColor Yellow }
function Falha($texto)  { Write-Host "  [X]  $texto" -ForegroundColor Red }

function Ollama-Respondendo {
    try { $r = Invoke-WebRequest -Uri $OllamaUrl -UseBasicParsing -TimeoutSec 3; return ($r.StatusCode -eq 200) }
    catch { return $false }
}

function Esperar-Ollama([int]$segundos) {
    for ($i = 0; $i -lt $segundos; $i++) {
        if (Ollama-Respondendo) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

# Pede uma resposta curta ao modelo. Devolve $null se deu certo, ou a mensagem de erro do Ollama.
function Testar-Modelo([string]$m) {
    $corpo = @{ model = $m; prompt = 'Responda apenas: OK'; stream = $false; keep_alive = '5m' } | ConvertTo-Json
    try {
        $resp = Invoke-RestMethod -Uri "$OllamaUrl/api/generate" -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) -ContentType 'application/json' -TimeoutSec 300
        if ($resp.response) { return $null }
        return 'a IA devolveu uma resposta vazia'
    } catch {
        $detalhe = $_.ErrorDetails.Message
        if ([string]::IsNullOrWhiteSpace($detalhe)) { $detalhe = $_.Exception.Message }
        return $detalhe
    }
}

function Achar-Pasta-Ollama {
    $candidatos = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Ollama'),
        (Join-Path $env:ProgramFiles 'Ollama')
    )
    foreach ($c in $candidatos) {
        if (Test-Path (Join-Path $c 'ollama.exe')) { return $c }
    }
    $cmd = Get-Command ollama.exe -ErrorAction SilentlyContinue
    if ($cmd) { return (Split-Path $cmd.Source) }
    return $null
}

Clear-Host
Write-Host '============================================' -ForegroundColor Magenta
Write-Host '   IA local para o GLPI - Instalador'        -ForegroundColor Magenta
Write-Host '============================================' -ForegroundColor Magenta

try {
    # ---------- 0. Endereço do GLPI ----------
    while ([string]::IsNullOrWhiteSpace($GlpiOrigem) -or $GlpiOrigem -notmatch '^https?://[^/\s]+$') {
        $GlpiOrigem = (Read-Host 'Endereço do seu GLPI, só até o domínio (ex.: https://glpi.suaempresa.com.br)').Trim().TrimEnd('/')
        if ($GlpiOrigem -match '^(https?://[^/\s]+)') { $GlpiOrigem = $Matches[1] }
    }
    Ok "GLPI: $GlpiOrigem"

    # ---------- 1. Memória RAM e modelo ----------
    Titulo '1/6 Verificando o computador'
    $ramGB = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
    # Modelo padrão do time: gemma3:4b. Só PCs com menos de 8 GB usam o gemma3:1b.
    if ($ramGB -ge 8) { $modelo = 'gemma3:4b' }
    else              { $modelo = 'gemma3:1b' }
    Ok "Memória RAM: $ramGB GB  ->  modelo escolhido: $modelo"
    if ($ramGB -lt 8) { Aviso 'Pouca memória: o texto vai ser mais simples e pode ficar lento.' }

    $livreGB = [math]::Round((Get-PSDrive -Name ($env:LOCALAPPDATA.Substring(0,1))).Free / 1GB)
    if ($livreGB -lt 12) { Aviso "Pouco espaço em disco ($livreGB GB livres). O modelo ocupa de 1 a 9 GB." }

    # ---------- 2. Instalar o Ollama ----------
    Titulo '2/6 Ollama'
    $pasta = Achar-Pasta-Ollama
    if ($pasta) {
        Ok "Ollama já instalado em $pasta"
    } else {
        Write-Host '  Baixando o Ollama (pode levar alguns minutos)...'
        $instalador = Join-Path $env:TEMP 'OllamaSetup.exe'
        Invoke-WebRequest -Uri 'https://ollama.com/download/OllamaSetup.exe' -OutFile $instalador -UseBasicParsing
        Write-Host '  Instalando...'
        $p = Start-Process -FilePath $instalador -ArgumentList '/SP-','/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART' -Wait -PassThru
        if ($p.ExitCode -ne 0) { throw "O instalador do Ollama terminou com código $($p.ExitCode)." }
        $pasta = Achar-Pasta-Ollama
        if (-not $pasta) { throw 'Instalei o Ollama, mas não encontrei o ollama.exe. Reinicie o PC e rode este instalador de novo.' }
        Ok "Ollama instalado em $pasta"
    }
    $ollamaExe = Join-Path $pasta 'ollama.exe'
    $appExe    = Join-Path $pasta 'ollama app.exe'

    # ---------- 3. Liberar o GLPI (OLLAMA_ORIGINS) ----------
    Titulo '3/6 Liberando o GLPI no Ollama'
    $atual = [Environment]::GetEnvironmentVariable('OLLAMA_ORIGINS', 'User')
    if ([string]::IsNullOrWhiteSpace($atual)) {
        $novo = $GlpiOrigem
    } elseif (($atual -split ',') -contains $GlpiOrigem) {
        $novo = $atual
    } else {
        $novo = "$atual,$GlpiOrigem"
    }
    [Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', $novo, 'User')
    $env:OLLAMA_ORIGINS = $novo   # vale também para o Ollama que será aberto por este instalador
    Ok "OLLAMA_ORIGINS = $novo"

    # ---------- 4. Reiniciar o Ollama ----------
    Titulo '4/6 Reiniciando o Ollama'
    Get-Process -Name 'ollama app', 'ollama' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    if (Test-Path $appExe) { Start-Process -FilePath $appExe } else { Start-Process -FilePath $ollamaExe -ArgumentList 'serve' -WindowStyle Hidden }
    if (-not (Esperar-Ollama 60)) { throw 'O Ollama não respondeu em http://localhost:11434. Abra o Ollama pelo menu Iniciar e rode o instalador de novo.' }
    Ok 'Ollama rodando'

    # ---------- 5. Baixar o modelo ----------
    Titulo "5/6 Baixando o modelo de IA ($modelo)"
    Write-Host '  Isso pode levar de 5 a 30 minutos, dependendo da internet. Não feche esta janela.'
    & $ollamaExe pull $modelo
    if ($LASTEXITCODE -ne 0) { throw "Não consegui baixar o modelo $modelo." }
    Ok "Modelo $modelo pronto"

    # ---------- 6. Testes ----------
    Titulo '6/6 Testando'
    $liberado = $false
    try {
        $r = Invoke-WebRequest -Uri "$OllamaUrl/api/chat" -Method Options -UseBasicParsing -TimeoutSec 10 -Headers @{ 'Origin' = $GlpiOrigem; 'Access-Control-Request-Method' = 'POST' }
        $liberado = ($r.StatusCode -eq 204 -or $r.StatusCode -eq 200) -and ($r.Headers['Access-Control-Allow-Origin'])
    } catch { $liberado = $false }
    if ($liberado) { Ok 'O GLPI tem permissão para usar a IA' }
    else { Falha 'O Ollama ainda recusa o GLPI. Reinicie o computador e rode este instalador de novo.' }

    Write-Host '  Aquecendo a IA (primeira resposta é mais lenta)...'
    $erro = Testar-Modelo $modelo
    $menores = @('gemma3:4b', 'gemma3:1b')
    foreach ($menor in $menores) {
        if (-not $erro) { break }
        if ($menor -eq $modelo -or ($modelo -eq 'gemma3:1b')) { continue }
        Aviso "O modelo $modelo não conseguiu carregar: $erro"
        Aviso "Provável falta de memória livre. Trocando para um modelo menor: $menor"
        & $ollamaExe pull $menor
        if ($LASTEXITCODE -ne 0) { throw "Não consegui baixar o modelo $menor." }
        $grande = $modelo
        $modelo = $menor
        $erro = Testar-Modelo $modelo
        if (-not $erro) {
            & $ollamaExe rm $grande | Out-Null
            Ok "Removido o modelo $grande, que não cabe neste PC (libera espaço em disco)"
        }
    }
    if ($erro) { throw "A IA não conseguiu responder: $erro. Feche programas pesados, reinicie o PC e rode o instalador de novo." }
    Ok "A IA respondeu (modelo $modelo)"

    # ---------- Navegador ----------
    Titulo 'Últimos passos no navegador'
    Write-Host '  1) Instale a extensão Tampermonkey (vai abrir a página da Chrome Web Store).'
    Write-Host '  2) Em chrome://extensions > Tampermonkey > Detalhes, ative "Permitir scripts de usuário".'
    Write-Host '  3) Instale o script do GLPI (vai abrir em seguida) e clique em "Instalar".'
    Start-Process 'https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo'
    if ($ScriptUrl) {
        Read-Host '  Depois de instalar o Tampermonkey, aperte ENTER para abrir o script'
        Start-Process $ScriptUrl
    } else {
        Aviso 'Link do script não configurado: peça o link ao responsável pela ferramenta.'
    }

    Write-Host ''
    Write-Host '============================================' -ForegroundColor Green
    Write-Host '  Pronto! Abra um chamado no GLPI e use'      -ForegroundColor Green
    Write-Host '  "Melhorar texto" ou o botão "Lote IA".'     -ForegroundColor Green
    Write-Host '============================================' -ForegroundColor Green
}
catch {
    Write-Host ''
    Falha $_.Exception.Message
    Write-Host '  Tire um print desta janela e envie ao responsável pela ferramenta.' -ForegroundColor Yellow
}
