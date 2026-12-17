# Launch YTAnalytics Studio (FastAPI backend + Vite React frontend)
# Auto-installs Python venv and npm dependencies on a fresh machine.
$ErrorActionPreference = "Stop"

Write-Host "Starting YTAnalytics Studio..." -ForegroundColor Cyan

# 1. Auto-setup Python venv if missing
$venvPython = "$PSScriptRoot\backend\.venv\Scripts\python.exe"
$venvUvicorn = "$PSScriptRoot\backend\.venv\Scripts\uvicorn.exe"
if (-not (Test-Path $venvUvicorn)) {
    Write-Host "First-time setup: creating Python virtual environment & installing backend packages..." -ForegroundColor Yellow
    python -m venv "$PSScriptRoot\backend\.venv"
    & $venvPython -m pip install -r "$PSScriptRoot\backend\requirements.txt"
}

# 2. Auto-setup frontend node_modules if missing
if (-not (Test-Path "$PSScriptRoot\frontend\node_modules")) {
    Write-Host "First-time setup: installing frontend npm packages..." -ForegroundColor Yellow
    Push-Location "$PSScriptRoot\frontend"
    npm install
    Pop-Location
}

$backendJob = Start-Process -FilePath $venvUvicorn `
    -ArgumentList "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
    -WorkingDirectory "$PSScriptRoot\backend" `
    -PassThru

Write-Host "Backend API running at http://127.0.0.1:8000 (PID: $($backendJob.Id))" -ForegroundColor Green
Write-Host "Starting Frontend at http://localhost:5173 ..." -ForegroundColor Cyan

try {
    Push-Location "$PSScriptRoot\frontend"
    npm run dev
}
finally {
    Pop-Location
    if ($backendJob -and !$backendJob.HasExited) {
        Write-Host "Stopping backend..." -ForegroundColor Yellow
        Stop-Process -Id $backendJob.Id -Force -ErrorAction SilentlyContinue
    }
}
