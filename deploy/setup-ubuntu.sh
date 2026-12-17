#!/usr/bin/env bash
set -euo pipefail

echo "==> Kinetik — przygotowanie do uruchomienia na Ubuntu Server"

if ! command -v node >/dev/null 2>&1; then
  echo "Brak Node.js. Zainstaluj Node.js 22 LTS:"
  echo "  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -"
  echo "  sudo apt-get install -y nodejs"
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Wymagany jest Node.js w wersji >= 20 (wykryto $(node -v))."
  exit 1
fi

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "==> Utworzono plik .env na podstawie .env.example."
  echo "    WAŻNE: Uzupełnij GEMINI_API_KEY oraz APP_URL w pliku .env przed uruchomieniem."
fi

echo "==> Instalowanie zależności..."
npm ci

echo "==> Budowanie aplikacji (klient + serwer)..."
npm run build

echo ""
echo "Gotowe! Aplikację uruchomisz poleceniem:"
echo "  npm run start:prod"
echo ""
echo "Dla stałego działania w tle użyj deploy/kinetik.service (systemd) lub docker compose up -d --build."
