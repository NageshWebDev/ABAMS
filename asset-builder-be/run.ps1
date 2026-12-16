$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$activate = Join-Path $PSScriptRoot ".venv\Scripts\Activate.ps1"
if (-not (Test-Path $activate)) {
  Write-Error "Virtual env not found. From this folder run: python -m venv .venv"
}

. $activate
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
