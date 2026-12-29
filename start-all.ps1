# One-command launcher for APSRTC Smart Transit & Road Mitra (Windows PowerShell)
# Frees any stale Listen/Bound sockets on 4000, 5173, 5174, 8001, then opens all 4 servers.

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Clearing stale processes on ports 4000, 5173, 5174, 8001..." -ForegroundColor Cyan
foreach ($p in 4000, 5173, 5174, 8001) {
    Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        Where-Object { $_ -gt 4 } |
        ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
}
Start-Sleep -Milliseconds 500

Write-Host "Launching all 4 terminals..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\apsrtc-smart-transit\backend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\apsrtc-smart-transit\frontend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\road-mitra\backend'; python -m uvicorn app.main:app --host 127.0.0.1 --port 8001"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\road-mitra\frontend'; npm run dev"

Write-Host ""
Write-Host "Open in your browser:" -ForegroundColor Yellow
Write-Host "  APSRTC Smart Transit (GTFS + Voice):  http://localhost:5173"
Write-Host "  Road Mitra (Simulation + Vizag):      http://localhost:5174"
Write-Host "  Road Mitra Visakhapatnam Network:     http://localhost:5174/vizag"
Write-Host "  Road Mitra Duvvada Station Hub:       http://localhost:5174/duvvada"
