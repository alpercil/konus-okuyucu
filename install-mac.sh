#!/bin/bash
# Konuş — macOS kurulumu: sunucuyu ~/.konus/app'e kurar, oturum açılınca kendiliğinden başlatır.
set -e
KAYNAK="$(cd "$(dirname "$0")" && pwd)"
HEDEF="$HOME/.konus/app"
PY="$(command -v python3 || true)"
if [ -z "$PY" ]; then
  echo "python3 bulunamadı. Önce Python 3 kurun: https://www.python.org/downloads/ (ya da: xcode-select --install)"; exit 1
fi
mkdir -p "$HEDEF" "$HOME/Library/LaunchAgents"
cp "$KAYNAK/server/konus_sunucu.py" "$KAYNAK/server/requirements.txt" "$HEDEF/"
[ -d "$HEDEF/venv" ] || "$PY" -m venv "$HEDEF/venv"
"$HEDEF/venv/bin/pip" install -q --upgrade pip
"$HEDEF/venv/bin/pip" install -q -r "$HEDEF/requirements.txt"
PL="$HOME/Library/LaunchAgents/com.konus.sunucu.plist"
cat > "$PL" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.konus.sunucu</string>
  <key>ProgramArguments</key><array>
    <string>$HEDEF/venv/bin/python</string><string>$HEDEF/konus_sunucu.py</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>$HOME/.konus/sunucu.err</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/com.konus.sunucu" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PL"
sleep 2
if curl -s http://127.0.0.1:47310/saglik | grep -q tamam; then
  echo "✓ Konuş sunucusu çalışıyor (127.0.0.1:47310)."
else
  echo "✗ Sunucu başlamadı. Ayrıntı: $HOME/.konus/sunucu.err"; exit 1
fi
echo
echo "Son adım (Chrome eklentisi):"
echo "  1) Chrome'da chrome://extensions adresini açın, sağ üstten 'Geliştirici modu'nu açın."
echo "  2) 'Paketlenmemiş öğe yükle' → şu klasörü seçin: $KAYNAK/extension"
echo "  3) claude.ai sekmesini yenileyin."
