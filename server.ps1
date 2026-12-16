param(
    [int]$Port = 8765
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$mimeTypes = @{
    '.html'        = 'text/html; charset=utf-8'
    '.css'         = 'text/css; charset=utf-8'
    '.js'          = 'application/javascript; charset=utf-8'
    '.webmanifest' = 'application/manifest+json; charset=utf-8'
    '.json'        = 'application/json; charset=utf-8'
    '.png'         = 'image/png'
    '.ico'         = 'image/x-icon'
    '.svg'         = 'image/svg+xml'
}

$listener = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Any, $Port)
$listener.Start()

$lanIps = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
    Where-Object { $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and -not [System.Net.IPAddress]::IsLoopback($_) } |
    Select-Object -ExpandProperty IPAddressToString

Write-Host ""
Write-Host "====================================================" -ForegroundColor Yellow
Write-Host "  Questlog Mobile Server laeuft auf Port $Port" -ForegroundColor Yellow
Write-Host "====================================================" -ForegroundColor Yellow
Write-Host ""
Write-Host "Oeffne auf deinem iPhone in Safari eine dieser Adressen:" -ForegroundColor White
foreach ($ip in $lanIps) {
    Write-Host ("  http://{0}:{1}/" -f $ip, $Port) -ForegroundColor Cyan
}
Write-Host ("  (Lokal auf diesem PC: http://localhost:{0}/)" -f $Port) -ForegroundColor Gray
Write-Host ""
Write-Host "Hinweis: iPhone und PC muessen im selben WLAN sein." -ForegroundColor Gray
Write-Host "Zum Beenden dieses Fenster einfach schliessen." -ForegroundColor Gray
Write-Host ""

try {
    while ($true) {
        $client = $listener.AcceptTcpClient()
        try {
            $stream = $client.GetStream()
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
            $requestLine = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($requestLine)) {
                $client.Close()
                continue
            }

            # Drain headers
            while ($true) {
                $hdr = $reader.ReadLine()
                if ([string]::IsNullOrEmpty($hdr)) { break }
            }

            $parts = $requestLine.Split(' ')
            $rawPath = if ($parts.Length -ge 2) { $parts[1] } else { '/' }
            $cleanPath = ($rawPath -split '\?')[0]
            $cleanPath = [Uri]::UnescapeDataString($cleanPath).TrimStart('/')
            if ([string]::IsNullOrEmpty($cleanPath)) { $cleanPath = 'index.html' }

            $safeRel = $cleanPath.Replace('/', '\')
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $safeRel))

            if (-not $fullPath.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
                $body = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $header = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
                $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
                $stream.Write($hdrBytes, 0, $hdrBytes.Length)
                $stream.Write($body, 0, $body.Length)
            }
            else {
                $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
                $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
                $body = [System.IO.File]::ReadAllBytes($fullPath)
                $header = "HTTP/1.1 200 OK`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
                $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
                $stream.Write($hdrBytes, 0, $hdrBytes.Length)
                $stream.Write($body, 0, $body.Length)
            }
        }
        catch {
            # Ignore single-connection errors
        }
        finally {
            $client.Close()
        }
    }
}
finally {
    $listener.Stop()
}
