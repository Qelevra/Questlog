Set-Location -Path $PSScriptRoot

$status = git status --porcelain
if (-not $status) {
    Write-Host "Keine neuen Aenderungen zum Synchen gefunden." -ForegroundColor Yellow
    Read-Host "Enter druecken zum Beenden"
    exit 0
}

$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
$msg = Read-Host "Commit-Nachricht eingeben (leer = 'Sync $timestamp')"
if ([string]::IsNullOrWhiteSpace($msg)) {
    $msg = "Sync $timestamp"
}

git add .
git commit -m $msg
if ($LASTEXITCODE -ne 0) {
    Write-Host "Fehler bei git commit." -ForegroundColor Red
    Read-Host "Enter druecken zum Beenden"
    exit 1
}

git push origin main
if ($LASTEXITCODE -ne 0) {
    Write-Host "Fehler bei git push." -ForegroundColor Red
    Read-Host "Enter druecken zum Beenden"
    exit 1
}

Write-Host "Erfolgreich zu GitHub (main) gepusht!" -ForegroundColor Green
Read-Host "Enter druecken zum Beenden"