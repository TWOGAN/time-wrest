# Деплой TIME WREST на Railway (продакшен)

> Актуально на 31.12.2026. Сайт: **https://time-wrest-production.up.railway.app**

## Как устроено

```
GitHub (TWOGAN/time-wrest, public)
   │  push в main
   ▼
GitHub Actions «Publish Docker image (GHCR)» (.github/workflows/docker-publish.yml)
   │  docker build по Dockerfile → push
   ▼
ghcr.io/twogan/time-wrest:latest  (публичный образ, анонимная загрузка работает)
   │  Railway → сервис time-wrest, source = Docker Image
   ▼
Railway Free (регион iad): контейнер + Volume 500 МБ → /app/data
   └─ домен: https://time-wrest-production.up.railway.app
```

**Почему так, а не `railway up`:** в этой сети прямая загрузка исходников на `backboard.railway.com` обрывается после ~64 КБ (connection reset), поэтому `railway up` не работает. Railway также не подключает репозиторий без привязки GitHub-аккаунта к Railway. Схема «GitHub → GHCR → Railway image» обходит оба ограничения.

## Что настроено в Railway

| Что | Значение |
|---|---|
| Проект / сервис | `time-wrest` (id `9b818be9-c32e-4c71-9ad9-c27d26180586`) / сервис `time-wrest` (id `649c6aae-13ad-4662-aac4-561492fe8e4c`) |
| Источник | Docker image `ghcr.io/twogan/time-wrest:latest` |
| Домен | `time-wrest-production.up.railway.app`, target port **8080** (Railway сам задаёт `PORT=8080`) |
| Volume | `time-wrest-volume`, 500 МБ (лимит Free), mount `/app/data` |
| Конфиг | `railway.json` в корне репо (builder DOCKERFILE, healthcheck `/api/health`, restart ON_FAILURE) |
| Healthcheck | `GET /api/health` (отдаёт `{"ok":true,...}`) |

### Переменные окружения сервиса

| Переменная | Значение / примечание |
|---|---|
| `DATA_DIR` | `/app/data` |
| `BACKUP_DIR` | `/app/data/backups` (внутри volume) |
| `AUTO_SEED` | `true` — при пустой базе выполняет «чистый старт» (без демо-данных) |
| `ADMIN_LOGIN` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | логин `admin`, `admin@timewrest.ru`, пароль администратора (задан при первом деплое) |
| `AUTH_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `CRON_SECRET` | сгенерированы заново для продакшена (не локальные) |
| `APP_URL` | `https://time-wrest-production.up.railway.app` |
| `PAYMENT_PROVIDER` | `demo` (реальные платежи подключаются позже: `yookassa`/`stripe` + ключи) |
| `DEMO_HINTS` | `false` |
| `SESSION_TTL_DAYS` | `7` |

`DEMO_SEED=true` НЕ задан — поэтому продакшен стартует с чистой лигой (сезон 1 ждёт запуска в админке). Чтобы получить демо-лигу, задайте `DEMO_SEED=true` до первого запуска (на пустой базе).

Опциональные интеграции (ключи задаются в Railway → Variables или в админке «Интеграции»): `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `VK_TOKEN`, `VK_NOTIFY_PEER_ID`, `VK_API_VERSION`.

## Первый запуск (что произошло)

1. `ensure-db` на пустом томе выполнил чистый старт: схема, коэффициенты, настройки, 3 режима, сезон «Сезон 1 · Зима 2026/27» (ожидает запуска), один администратор.
2. Одноразовый код входа сотрудника напечатан в логах деплоя и сохранён в `/app/data/seed-credentials.txt` внутри volume.
3. Проверка персистентности: после `railway service restart` в логах нет повторного «чистого старта» (база с томa читается), `/api/health` → 200.

## Резервные копии и восстановление паролей

- **Бэкап БД:** админка → «Обзор лиги» → кнопка **«Бэкап БД»** (`GET /api/admin/backup`, только для администратора): отдаёт снимок SQLite (`VACUUM INTO`), безопасный на живой базе, и пишет запись в аудит. Файлы загрузок (`/app/data/uploads`) в дамп не входят — их нужно периодически скачивать отдельно (Railway CLI `service files` / SSH), на Free-тарифе автоматических бэкапов volume нет.
- **Пользователь забыл пароль:** почта может быть не настроена, поэтому в админке → «Пользователи» → **«Сбросить пароль»** генерирует новый пароль (показывается один раз), завершает все сессии пользователя и отзывает старые ссылки сброса. Для самостоятельного восстановления через письмо нужен `RESEND_API_KEY` + подтверждённый домен отправителя.
- **Сброс пароля сотрудника:** в разделе «Сотрудники» кнопка «Новый код» выдаёт одноразовый код входа; пароль сотрудника меняется в его личном кабинете.

## Как обновить сайт

```powershell
cd time-wrest
git add -A
git commit -m "…"
git push origin main
# дождаться workflow «Publish Docker image (GHCR)» в GitHub Actions (~1–2 мин)
railway service redeploy --from-source -y   # подтянет свежий :latest из GHCR
```

Если Railway CLI не установлен: `npm i -g @railway/cli`, `railway login`, затем из папки проекта `railway link` (проект `time-wrest`, сервис `time-wrest`).

Полезные команды (из папки проекта):

```powershell
railway status                 # проект/сервис/домен
railway service list --json    # статус деплоя, реплики, volume, регион
railway logs -s time-wrest --lines 60
railway volume list --json
railway domain list --json
railway variable list --kv     # осторожно: печатает секреты
```

## Особенности бесплатного тарифа Railway (на 31.12.2026)

- $5 кредитов каждый месяц, без карты; 1 проект, до 3 сервисов, 0.5 ГБ RAM и 1 vCPU на сервис.
- **Сон:** сервис засыпает через 5–10 минут без исходящего трафика и просыпается при следующем запросе (первое открытие после простоя может занять несколько секунд).
- Volume — 0.5 ГБ (база + загрузки). Для реальной лиги с большим количеством фото может понадобиться платный тариф или внешнее хранилище.
- Свой домен на Free недоступен (только `*.up.railway.app`); выбор региона — только в триале (сейчас сервис в `iad`, США).
- `railway.json` помечен Railway как deprecated (Config as Code) — файл продолжает работать; при желании можно позже перейти на `.railway/railway.ts` (`railway config migrate`).

## Ограничения текущей схемы

- Образ собирается в GitHub Actions при каждом push в `main`; Railway сам не пересобирается — нужен `railway service redeploy --from-source -y` (или кнопка Redeploy в дашборде).
- `railway up` и SFTP-команды (`railway service files`, `railway ssh`) из этой сети могут не работать из-за обрыва соединений; для операций с данными используйте админку сайта и HTTP API.
- Репозиторий публичный (код виден всем). Секреты в репозитории отсутствуют: `.env.local`, `data/`, `backups/` в `.gitignore` и `.dockerignore`.
