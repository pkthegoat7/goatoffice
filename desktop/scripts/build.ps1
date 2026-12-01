# Gera o instalador NSIS (dist-electron\<Nome>-setup.exe).
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\build.ps1 [-Portatil]
# Precisa de ..\server.js (exportando start) e ..\public\index.html.
#
# - O C: desta máquina vive cheio: os caches do Electron/electron-builder/npm vão
#   para F:\cache quando o F: existe.
# - Repo privado sem electron\update.local.json = app que só se atualiza em PC com
#   o gh logado. O script avisa e para, a menos que passe -SemToken.
param(
	[switch]$Portatil,
	[switch]$SemToken
)
$ErrorActionPreference = 'Stop'
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

if (Test-Path 'F:\') {
	$cache = 'F:\cache'
	$env:ELECTRON_CACHE = "$cache\electron"
	$env:ELECTRON_BUILDER_CACHE = "$cache\electron-builder"
	$env:npm_config_cache = "$cache\npm"
	$env:electron_config_cache = $env:ELECTRON_CACHE
	$env:TEMP = "$cache\temp"
	$env:TMP = $env:TEMP
	New-Item -ItemType Directory -Force $env:ELECTRON_CACHE, $env:ELECTRON_BUILDER_CACHE, $env:npm_config_cache, $env:TEMP | Out-Null
}

# Confere os arquivos do app antes de empacotar
if (-not (Test-Path '..\server.js') -or -not (Test-Path '..\public\index.html')) {
	Write-Host 'Faltam ..\server.js ou ..\public\index.html: nada a empacotar ainda.' -ForegroundColor Yellow
	exit 1
}
node -e "process.exit(typeof require('../server.js').start === 'function' ? 0 : 1); "
if ($LASTEXITCODE -ne 0) {
	Write-Host '..\server.js ainda nao exporta start().' -ForegroundColor Yellow
	exit 1
}

$pkg = Get-Content package.json -Raw | ConvertFrom-Json
$repo = $pkg.autoupdate.repo
if ($repo -and -not (Test-Path 'electron\update.local.json') -and -not $SemToken) {
	$publico = $false
	try {
		Invoke-RestMethod "https://api.github.com/repos/$repo" -Headers @{ 'User-Agent' = 'build' } | Out-Null
		$publico = $true
	} catch {}
	if (-not $publico) {
		Write-Host "Falta electron\update.local.json (repo $repo é privado)." -ForegroundColor Yellow
		Write-Host 'Sem ele, o app instalado só se atualiza em PC com o gh logado. Crie o token (veja references/autoupdate.md da skill) ou rode com -SemToken.'
		exit 1
	}
}

if (-not (Test-Path 'node_modules')) { npm install }
if (-not (Test-Path 'node_modules\electron\path.txt')) { node node_modules\electron\install.js }
$alvo = if ($Portatil) { 'portable' } else { 'nsis' }
npx electron-builder --win $alvo --publish never
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Get-ChildItem dist-electron -Filter '*.exe' | Sort-Object LastWriteTime -Descending | Select-Object -First 1 |
	ForEach-Object { Write-Host ("Pronto: {0} ({1:N1} MB)" -f $_.FullName, ($_.Length / 1MB)) -ForegroundColor Green }
