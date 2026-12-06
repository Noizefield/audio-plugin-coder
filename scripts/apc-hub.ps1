<#
.SYNOPSIS
    Start the APC Hub live dashboard (read-only command center).
.DESCRIPTION
    Launches hub/server.js (Node stdlib only, loopback 127.0.0.1) and opens
    the dashboard in the default browser. The server never writes or builds;
    its toolchain report runs only version probes such as `python --version`.
.PARAMETER Port
    Local port to listen on. Default 4872.
.PARAMETER NoOpen
    Start the server without opening the browser.
#>
param(
    [int]$Port = 4872,
    [switch]$NoOpen
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Server = Join-Path (Join-Path $RepoRoot 'hub') 'server.js'
$Node = (Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1).Source

if (-not (Test-Path $Server)) { throw "Hub server not found: $Server" }
if (-not $Node) { throw 'Node.js (>=18) is required for APC Hub. See docs/hub.md.' }

$NodeArgs = @($Server, '--port', "$Port")
if ($NoOpen) { $NodeArgs += '--no-open' }

function Get-ApcToolVersion {
    param([string[]]$Names, [string[]]$Arguments)

    foreach ($Name in $Names) {
        $Command = Get-Command $Name -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandType -eq 'Application' } |
            Select-Object -First 1
        if (-not $Command) { continue }
        try {
            $Output = @(& $Command.Source @Arguments 2>$null)
            if ($LASTEXITCODE -eq 0) {
                $Line = $Output | ForEach-Object { "$($_)".Trim() } | Where-Object { $_ } | Select-Object -First 1
                if ($Line) { return $Line }
            }
        } catch { }
    }
    return $null
}

$PythonVersion = Get-ApcToolVersion -Names @('python', 'python3', 'py') -Arguments @('--version')
$CmakeVersion = Get-ApcToolVersion -Names @('cmake') -Arguments @('--version')
$PreviousPythonVersion = [Environment]::GetEnvironmentVariable('APC_HUB_PYTHON_VERSION', 'Process')
$PreviousCmakeVersion = [Environment]::GetEnvironmentVariable('APC_HUB_CMAKE_VERSION', 'Process')
if ($PythonVersion) { $env:APC_HUB_PYTHON_VERSION = $PythonVersion }
if ($CmakeVersion) { $env:APC_HUB_CMAKE_VERSION = $CmakeVersion }

Write-Host "-> APC Hub starting (http://localhost:$Port/)" -ForegroundColor Cyan
try {
    & $Node @NodeArgs
} finally {
    if ($null -eq $PreviousPythonVersion) { Remove-Item Env:APC_HUB_PYTHON_VERSION -ErrorAction SilentlyContinue }
    else { $env:APC_HUB_PYTHON_VERSION = $PreviousPythonVersion }
    if ($null -eq $PreviousCmakeVersion) { Remove-Item Env:APC_HUB_CMAKE_VERSION -ErrorAction SilentlyContinue }
    else { $env:APC_HUB_CMAKE_VERSION = $PreviousCmakeVersion }
}
