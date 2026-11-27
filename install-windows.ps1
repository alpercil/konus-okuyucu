# Konuş — Windows kurulumu: sunucuyu %USERPROFILE%\.konus\app'e kurar, oturum açılınca kendiliğinden başlatır.
# Çalıştırma: PowerShell'de  powershell -ExecutionPolicy Bypass -File install-windows.ps1
$ErrorActionPreference = "Stop"
$Kaynak = Split-Path -Parent $MyInvocation.MyCommand.Path
$Hedef = Join-Path $env:USERPROFILE ".konus\app"
$py = Get-Command py -ErrorAction SilentlyContinue
if (-not $py) { $py = Get-Command python -ErrorAction SilentlyContinue }
if (-not $py) { Write-Host "Python bulunamadı. https://www.python.org/downloads/ adresinden kurun ('Add to PATH' işaretli)."; exit 1 }
New-Item -ItemType Directory -Force -Path $Hedef | Out-Null
Copy-Item "$Kaynak\server\konus_sunucu.py", "$Kaynak\server\requirements.txt" $Hedef -Force
if (-not (Test-Path "$Hedef\venv")) { & $py.Source -m venv "$Hedef\venv" }
& "$Hedef\venv\Scripts\python.exe" -m pip install -q --upgrade pip
& "$Hedef\venv\Scripts\python.exe" -m pip install -q -r "$Hedef\requirements.txt"
# Başlangıçta pencere açmadan çalıştır (pythonw)
$Baslangic = [Environment]::GetFolderPath("Startup")
$Kisayol = (New-Object -ComObject WScript.Shell).CreateShortcut("$Baslangic\Konus sunucu.lnk")
$Kisayol.TargetPath = "$Hedef\venv\Scripts\pythonw.exe"
$Kisayol.Arguments = "`"$Hedef\konus_sunucu.py`""
$Kisayol.WorkingDirectory = $Hedef
$Kisayol.Save()
Start-Process -FilePath "$Hedef\venv\Scripts\pythonw.exe" -ArgumentList "`"$Hedef\konus_sunucu.py`"" -WindowStyle Hidden
Start-Sleep -Seconds 3
try { Invoke-RestMethod http://127.0.0.1:47310/saglik | Out-Null; Write-Host "TAMAM: Konuş sunucusu çalışıyor (127.0.0.1:47310)." }
catch { Write-Host "HATA: Sunucu başlamadı. $env:USERPROFILE\.konus\sunucu.log dosyasına bakın."; exit 1 }
Write-Host ""
Write-Host "Son adım (Chrome eklentisi):"
Write-Host "  1) Chrome'da chrome://extensions adresini açın, sağ üstten 'Geliştirici modu'nu açın."
Write-Host "  2) 'Paketlenmemiş öğe yükle' → şu klasörü seçin: $Kaynak\extension"
Write-Host "  3) claude.ai sekmesini yenileyin."
