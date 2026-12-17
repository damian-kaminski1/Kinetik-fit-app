# Kinetik — Minimalistyczna aplikacja fitness (Self-Hosting na Ubuntu)

Aplikacja full-stack (React + Vite + Express + WebSocket + Firebase Firestore/Auth + Gemini Live API + Nano Banana 3 SVG Layers) gotowa do uruchomienia na własnym serwerze **Ubuntu 22.04 / 24.04**.

---

## 1. Pobranie projektu na serwer Ubuntu

Pobierz archiwum ZIP projektu z paska narzędzi AI Studio (lub wypchnij repozytorium na GitHub i sklonuj je na serwerze), a następnie rozpakuj w docelowym katalogu, np. `/opt/kinetik`:

```bash
sudo mkdir -p /opt/kinetik
sudo chown -R $USER:$USER /opt/kinetik
cd /opt/kinetik
# skopiuj lub rozpakuj tutaj pliki projektu
```

Utwórz plik `.env` i wpisz swój klucz `GEMINI_API_KEY` oraz adres domeny:

```bash
cp .env.example .env
nano .env
```

---

## 2. Opcja A — Uruchomienie przez Docker Compose (najszybsza)

Wymaga zainstalowanego `docker` oraz `docker-compose-plugin`:

```bash
docker compose up -d --build
```

Sprawdzenie działania:

```bash
curl http://127.0.0.1:3000/api/health
# Odpowiedź: {"ok":true}
```

---

## 3. Opcja B — Natywne uruchomienie na Ubuntu (Node.js 22 + systemd)

1. Zainstaluj Node.js 22 LTS (jeśli nie jest jeszcze zainstalowany):
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```
2. Zbuduj aplikację skryptem instalacyjnym:
   ```bash
   bash deploy/setup-ubuntu.sh
   ```
3. Przetestuj uruchomienie ręczne:
   ```bash
   npm run start:prod
   ```
4. Uruchom jako stałą usługę systemową (`systemd`):
   ```bash
   sudo cp deploy/kinetik.service /etc/systemd/system/kinetik.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now kinetik
   sudo systemctl status kinetik
   ```

---

## 4. Domena, HTTPS i WebSocket (Nginx + Certbot)

Do działania mikrofonu w **Trenerze AI** oraz logowania Google na własnej domenie przeglądarki wymagają **HTTPS**.

1. Zainstaluj Nginx i Certbot:
   ```bash
   sudo apt-get update && sudo apt-get install -y nginx certbot python3-certbot-nginx
   ```
2. Skopiuj przygotowaną konfigurację (zawiera już obsługę WebSocket `/api/live-coach`):
   ```bash
   sudo cp deploy/nginx.conf /etc/nginx/sites-available/kinetik
   sudo nano /etc/nginx/sites-available/kinetik   # zmień twojadomena.pl
   sudo ln -s /etc/nginx/sites-available/kinetik /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. Wystaw darmowy certyfikat SSL:
   ```bash
   sudo certbot --nginx -d twojadomena.pl
   ```

---

## 5. Logowanie Google (Firebase Auth) na własnej domenie

Aby logowanie przez Google działało pod adresem Twojego serwera Ubuntu:
1. Otwórz [Firebase Console](https://console.firebase.google.com/) i wybierz projekt z `firebase-applet-config.json`.
2. Przejdź do **Authentication → Settings → Authorized domains**.
3. Dodaj swoją domenę (np. `twojadomena.pl`) lub adres IP serwera.
