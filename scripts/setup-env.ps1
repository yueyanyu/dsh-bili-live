# Create the optional Python environment used by the Bilibili live watcher.
# Usage (from the repository root):
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup-env.ps1
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup-env.ps1 medium
param(
    [string]$Model = "small"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

$DataRoot = if ($env:BILI_LIVE_DATA_DIR) {
    $env:BILI_LIVE_DATA_DIR
} else {
    $Base = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME ".dsh" }
    Join-Path $Base "bili-live-data"
}

$Venv = Join-Path $DataRoot "venv"
if (-not (Test-Path $Venv)) {
    Write-Host "Creating virtual environment: $Venv"
    py -3 -m venv $Venv
}

$Python = Join-Path $Venv "Scripts\python.exe"
& $Python -m pip install --upgrade pip
& $Python -m pip install -r (Join-Path $RepoRoot "requirements.txt")
& $Python (Join-Path $RepoRoot "scripts\download_models.py") $Model

Write-Host ""
Write-Host "Python interpreter for sttPython / BILI_LIVE_PYTHON:"
Write-Host "  $Python"
Write-Host "Restart DeepSeek Harness after adding environment variables."
