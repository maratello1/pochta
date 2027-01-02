# Развёртывание «Почта Радости» на российском VPS (Docker + Caddy + SQLite WAL)

Краткая пошаговая инструкция для запуска боевой версии интернет-магазина с базой данных SQLite (WAL) на территории РФ (соблюдение ч. 5 ст. 18 152-ФЗ).

## 1. Требования к серверу (локализация 152-ФЗ)

Выберите VPS в **дата-центре на территории РФ** (например: Timeweb Cloud, Selectel, Beget, Reg.ru Cloud, Yandex Cloud):
- ОС: Ubuntu 22.04 LTS / 24.04 LTS или Debian 12
- Минимум: 1 vCPU, 2 ГБ RAM, 20 ГБ NVMe SSD
- Открытые порты в firewall: `22/tcp` (SSH), `80/tcp`, `443/tcp`, `443/udp` (HTTP/3)
- Доменное имя с A-записью, указывающей на IPv4 вашего VPS (например `pochta-nalchik.ru`)

> **Важно (152-ФЗ):** перед запуском приёма заявок подайте уведомление об обработке ПДн в Роскомнадзор и укажите реальные ИНН, ОГРНИП/ОГРН и ФИО в админ-панели (**Настройки и 152-ФЗ**).

## 2. Установка Docker и клонирование репозитория

```bash
sudo apt-get update && sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# Перелогиньтесь по SSH, чтобы применилась группа docker

sudo mkdir -p /opt/pochta && sudo chown "$USER:$USER" /opt/pochta
git clone <URL_ВАШЕГО_РЕПОЗИТОРИЯ> /opt/pochta
cd /opt/pochta
```

## 3. Настройка `.env`

```bash
cp .env.example .env
chmod 600 .env
```

Сгенерируйте криптографически стойкие значения и внесите в `.env`:

```bash
openssl rand -base64 24   # -> ADMIN_PASSWORD
openssl rand -hex 32      # -> ADMIN_SESSION_SECRET
```

Обязательно проверьте:
- `SITE_DOMAIN=pochta-nalchik.ru` (без `https://`)
- `NEXT_PUBLIC_SITE_URL=https://pochta-nalchik.ru`
- `ACME_EMAIL=<ваш реальный email для SSL-сертификатов Let's Encrypt>`
- `TRUST_PROXY_XFF=1` (приложение работает за Caddy)
- `TRUST_CLOUDFLARE_HEADERS=0` (если не используете Cloudflare)

> В режиме `NODE_ENV=production` вход с паролем по умолчанию отключён (`fail-closed`): без заданного `ADMIN_PASSWORD` авторизация владельца не сработает.

## 4. Настройка Telegram-бота для мгновенных заявок

1. Откройте `@BotFather` в Telegram → `/newbot` → получите `TELEGRAM_BOT_TOKEN`.
2. Добавьте бота в рабочую группу или напишите ему `/start`.
3. Получите `chat_id` (например через `https://api.telegram.org/bot<TOKEN>/getUpdates` после отправки любого сообщения).
4. Укажите `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` в `.env`.

Если Telegram временно недоступен, заказы всё равно сохраняются в SQLite и попадают в очередь **Transactional Outbox** (`Админ → Аналитика`), откуда их можно повторить в один клик.

## 5. Первый запуск и проверка

```bash
docker compose up -d --build
docker compose ps
```

Проверьте готовность сервиса и HTTPS:

```bash
curl -fsS https://pochta-nalchik.ru/api/health
```

Ожидаемый ответ: `{"ok":true,"status":"healthy","db":"ok","schemaVersion":"4",...}`.
Caddy автоматически выпустит и будет продлевать TLS-сертификат Let's Encrypt.

## 6. Автоматическое резервное копирование (cron)

Скрипт `scripts/backup-sqlite.sh` делает **безопасный онлайн-снимок** SQLite (`sqlite3 .backup` + `PRAGMA integrity_check`), архивирует папку `storage/` (оригиналы 300 DPI и фото витрины), считает `SHA256SUMS` и удаляет старые копии старше `BACKUP_RETENTION_DAYS` (по умолчанию 14 дней).

```bash
chmod +x /opt/pochta/scripts/backup-sqlite.sh
sudo mkdir -p /var/backups/pochta && sudo chmod 700 /var/backups/pochta

# Ручной тестовый запуск:
cd /opt/pochta && ./scripts/backup-sqlite.sh
```

Добавьте ежедневный бэкап в `crontab -e` (в 03:20 МСК / 00:20 UTC):

```cron
20 0 * * * cd /opt/pochta && BACKUP_DIR=/var/backups/pochta BACKUP_RETENTION_DAYS=14 ./scripts/backup-sqlite.sh >> /var/log/pochta-backup.log 2>&1
```

Рекомендуется периодически копировать `/var/backups/pochta` во внешнее российское S3-хранилище (Yandex Object Storage / Selectel S3 / Timeweb S3) с шифрованием.

### Восстановление из резервной копии

```bash
cd /opt/pochta
BACKUP_TS=<20270102T002000Z>

docker compose stop app
gunzip -c "/var/backups/pochta/${BACKUP_TS}/pochta.sqlite.gz" > /tmp/restore.sqlite
docker compose run --rm -T --no-deps --entrypoint sh app -c 'rm -f /app/src/data/pochta.sqlite-wal /app/src/data/pochta.sqlite-shm && cat > /app/src/data/pochta.sqlite' < /tmp/restore.sqlite
rm -f /tmp/restore.sqlite

# При необходимости восстановить загрузки 300 DPI и фото витрины:
if [ -f "/var/backups/pochta/${BACKUP_TS}/storage.tar.gz" ]; then
  docker compose run --rm -T --no-deps --entrypoint sh app -c 'tar -xzf - -C /app/src/data/storage' < "/var/backups/pochta/${BACKUP_TS}/storage.tar.gz"
fi

docker compose up -d app
```

## 7. Обновление приложения

```bash
cd /opt/pochta
./scripts/backup-sqlite.sh
git pull --ff-only
docker compose up -d --build app
docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>console.log(r.status, await r.text()))"
```

БД и загруженные фото хранятся в именованном Docker volume `pochta_data` и не затрагиваются при пересборке контейнера.

## 8. Чек-лист перед открытием клиентам

- [ ] Заменены `ADMIN_PASSWORD` и `ADMIN_SESSION_SECRET` (нет дефолтных значений)
- [ ] Заполнены реальные ИНН, ОГРНИП/ОГРН, ФИО и контакты в `/admin` → **Настройки и 152-ФЗ**
- [ ] Проверена выгрузка/импорт каталога через CSV (`/admin` → **Услуги / Товары**)
- [ ] Работает `https://<домен>/api/health` (`200 OK`)
- [ ] Проверен тестовый заказ и уведомление в Telegram-бот
- [ ] Настроен cron-бэкап и проверена целостность архива (`sha256sum -c SHA256SUMS`)
