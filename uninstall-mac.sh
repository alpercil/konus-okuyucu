#!/bin/bash
# Konuş sunucusunu kaldırır (Chrome eklentisini chrome://extensions'tan ayrıca kaldırın).
launchctl bootout "gui/$(id -u)/com.konus.sunucu" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/com.konus.sunucu.plist"
rm -rf "$HOME/.konus"
echo "Konuş sunucusu kaldırıldı."
