[CmdletBinding()]
param(
    [switch]$Install,
    [string]$Python = 'python'
)

$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$backend = Join-Path $repo 'backend'
$frontend = Join-Path $repo 'frontend'
$interpreter = Join-Path $repo '.venv\Scripts\python.exe'
$vite = Join-Path $frontend 'node_modules\vite\bin\vite.js'
$node = (Get-Command node.exe).Source

if ($Install) {
    if (-not (Test-Path -LiteralPath $interpreter)) {
        & $Python -m venv (Join-Path $repo '.venv')
        if ($LASTEXITCODE -ne 0) { throw 'Python 3.12 could not create the workspace environment.' }
    }
    & $interpreter -m pip install 'torch==2.8.0' --index-url 'https://download.pytorch.org/whl/cpu'
    if ($LASTEXITCODE -ne 0) { throw 'The CPU PyTorch installation failed.' }
    & $interpreter -m pip install -r (Join-Path $backend 'requirements.txt')
    if ($LASTEXITCODE -ne 0) { throw 'The backend dependency installation failed.' }
    npm.cmd --prefix $frontend ci
    if ($LASTEXITCODE -ne 0) { throw 'The frontend dependency installation failed.' }
}

if (-not (Test-Path -LiteralPath $interpreter) -or -not (Test-Path -LiteralPath $vite)) {
    throw 'Dependencies are missing. Run .\dev.ps1 -Install with Python 3.12 and Node.js installed.'
}

$logs = Join-Path $repo 'experiments\logs'
$logs = Join-Path $logs ('dev-{0}-{1}' -f (Get-Date -Format 'yyyyMMdd-HHmmss'), $PID)
New-Item -ItemType Directory -Force -Path $logs | Out-Null

function Get-AvailablePort([int]$PreferredPort) {
    foreach ($port in $PreferredPort..($PreferredPort + 20)) {
        $probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
        try {
            $probe.ExclusiveAddressUse = $true
            $probe.Start()
            return $port
        } catch [Net.Sockets.SocketException] {
            if ($_.Exception.SocketErrorCode -notin @('AddressAlreadyInUse', 'AccessDenied')) { throw }
        } finally {
            $probe.Stop()
        }
    }
    throw "No available loopback ports in the range $PreferredPort-$($PreferredPort + 20)."
}

function Assert-Running($Service) {
    $Service.Process.Refresh()
    if ($Service.Process.HasExited) {
        $code = $Service.Process.ExitCode
        $reason = if ($null -eq $code) { 'exit code unavailable' } else { "exit code $code" }
        throw "$($Service.Name) on port $($Service.Port) stopped ($reason). See $($Service.ErrorLog)."
    }
}

function Wait-ForHealth($Service) {
    $url = "http://127.0.0.1:$($Service.Port)/api/health"
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    do {
        Assert-Running $Service
        $health = $null
        try {
            $health = Invoke-RestMethod -Uri $url -TimeoutSec 2
        } catch {
            # The process may still be opening its loopback listener.
        }
        if ($health.status -eq 'ok' -and $health.service -eq 'quantumshield-ai') {
            Assert-Running $Service
            return
        }
        Start-Sleep -Milliseconds 450
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "$($Service.Name) did not return a QuantumShield health response at $url. See $($Service.ErrorLog)."
}

function Start-DevService([string]$Name, [int]$Port, [string]$Executable, [string]$Directory, [string[]]$Arguments, [string]$LogPrefix) {
    $errorLog = Join-Path $logs "$LogPrefix-error.log"
    $process = Start-Process -WindowStyle Hidden -PassThru -FilePath $Executable -WorkingDirectory $Directory `
        -ArgumentList $Arguments -RedirectStandardOutput (Join-Path $logs "$LogPrefix.log") `
        -RedirectStandardError $errorLog
    return [pscustomobject]@{ Name = $Name; Port = $Port; Process = $process; ErrorLog = $errorLog }
}

$services = @()
try {
    Write-Host 'Starting QuantumShield AI...'
    $apiPort = Get-AvailablePort 8000
    $services += Start-DevService -Name 'FastAPI' -Port $apiPort -Executable $interpreter -Directory $backend `
        -Arguments @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$apiPort") -LogPrefix 'dev-api'
    Wait-ForHealth $services[-1]
    $webPort = Get-AvailablePort 5173
    $previousApiPort = $env:QS_API_PORT
    try {
        $env:QS_API_PORT = "$apiPort"
        $services += Start-DevService -Name 'Vite' -Port $webPort -Executable $node -Directory $frontend `
            -Arguments @('node_modules/vite/bin/vite.js', '--port', "$webPort") -LogPrefix 'dev-web'
    } finally {
        $env:QS_API_PORT = $previousApiPort
    }
    Wait-ForHealth $services[-1]
    Write-Host "Dashboard http://127.0.0.1:$webPort/  |  OpenAPI http://127.0.0.1:$apiPort/docs"
    Write-Host "Press Ctrl+C to stop both processes. Logs are in $logs."
    while ($true) {
        foreach ($service in $services) {
            Assert-Running $service
        }
        Start-Sleep -Milliseconds 600
    }
} finally {
    foreach ($service in $services) {
        if (-not $service.Process.HasExited) {
            taskkill.exe /PID $service.Process.Id /T /F 2>$null | Out-Null
        }
    }
}
