# Бесплатный хостинг для TIME WREST — сравнение площадок

> Проверено **30.12.2026** по официальным страницам тарифов и документации. Тарифы меняются часто — перед регистрацией сверяйтесь со ссылками в конце документа.

## 1. Что нужно проекту

| Требование | Почему |
|---|---|
| Постоянный Node.js-сервер (Docker или `next start`) | Next.js 16 App Router, SSR, ~35 API-роутов; статический экспорт невозможен |
| Node.js ≥ 22.5 (в Docker — Node 24) | встроенный модуль `node:sqlite` |
| **Постоянный диск** (`/app/data`) | SQLite-база `timewrest.db`, загрузки в `data/uploads/`, бэкапы |
| ~0.5–1 ГБ RAM | production-рантайм Next.js; сборка `next build` требует заметно больше |
| HTTPS + публичный URL | cookie `Secure`, HSTS, вебхуки, письма |
| Желательно без карты и с доступом из РФ | аудитория и организаторы — в России |

**Вывод:** бесплатные хостинги статики (GitHub Pages, Netlify, Vercel, Cloudflare Pages) и serverless-платформы с эфемерным диском (Render, Koyeb, Back4App, Leapcell) **напрямую не подходят** — при рестарте/деплое/засыпании база и загрузки пропадут. Нужны варианты с постоянным диском (PaaS с volume) или полноценный VPS.

---

## 2. Работают без переделки кода

### 2.1. Сводная таблица

| Площадка | Что бесплатно | Диск / SQLite | RAM / CPU | Сон | Карта | Регион | Вердикт |
|---|---|---|---|---|---|---|---|
| **Railway Free** (обновлён 04.12.2026) | $5 кредитов каждый месяц, тариф не истекает | 1 volume **0.5 ГБ** на проект + bucket 10 ГБ | до 1 vCPU / **0.5 ГБ** на сервис | да, через 5–10 мин без исходящего трафика; пробуждение по запросу | **не нужна** | на Free регион не выбирается (выбор регионов — только в триале) | ✅ лучший «без карты» для демо и небольшой лиги; 0.5 ГБ на загрузки — мало |
| **Fly.io Free** (с 23.11.2026) | $5 usage каждый месяц (с картой); без карты — $1 на 7 дней | volume **$0.15/ГБ·мес**, до 5 ГБ на том | 256 МБ — $2.19/мес, 512 МБ — $3.69/мес (iad/ewr; Франкфурт ≈ +15%) | нет (always-on; можно включить auto-stop) | **нужна** | США/Европа и др. | ✅ лучший «полноценный» вариант при наличии иностранной карты |
| **Northflank Sandbox Free** | до **$20/мес** ресурсов, always-on | volumes включены ($0.116/ГБ·мес) | на выбор, в пределах $20/мес | нет | **нужна** (валидный платёжный метод для верификации) | несколько регионов | ✅ самый щедрый бесплатный тариф, если карта есть |
| **alwaysdata Free** | 0 € навсегда, «для личных нужд» | **1 ГБ SSD** (постоянный) | 256 МБ / ¼ CPU | сайт останавливается через 30 мин без запросов, стартует при обращении | **нужна валидация карты при регистрации** (без списания) | Франция | ✅ Node 22/24/26, HTTPS, свой домен; тесно для сборки |
| **Oracle Cloud Always Free** | VPS навсегда: 2×AMD micro (1 ГБ) или ARM **2 OCPU / 12 ГБ**, 200 ГБ диска | полноценный диск | зависит от формы | нет | **нужна** | домашний регион | ✅ максимум ресурсов; сложная регистрация, ARM-ёмкости и idle-reclaim |
| **Google Cloud Free Tier** | 1×e2-micro (1 ГБ RAM), 30 ГБ standard PD, 1 ГБ исходящего трафика/мес | полноценный диск | 1 ГБ / shared vCPU | нет | **нужна** | только США (us-west1, us-central1, us-east1) | ⚠️ запасной VPS-вариант; 1 ГБ трафика и внешний IPv4 могут стоить денег |
| **HelioHost Free (Johnny)** | 1 ГБ, безлимитный трафик, Node.js, PostgreSQL/SQLite | 1 ГБ | 200 ГБ памяти/день, 10k CPU/день | нет (шеринг) | не нужна | США | ⚠️ реально бесплатно, но свободные слоты ограничены, производительность шеринга |
| **Waifly Free** | 300 МБ RAM, 30% CPU, 1 ГБ SSD, 24/7, MySQL | 1 ГБ | 300 МБ / 0.3 CPU | нет; сервер останавливается после 3 дней оффлайна | не нужна | Париж | ⚠️ панель Pterodactyl (без SSH/root), бесплатный домен/SSL для Free не заявлен — для сайта неудобно |
| **Bothost / bot-hosting.net / ACLClouds** | 256 МБ RAM, 0.2–0.5 ГБ диска | 0.2–0.5 ГБ | 256 МБ / 0.25 vCPU | ACLClouds — сон 15 мин; остальные 24/7 | не нужна | РФ / ЕС | ⚠️ заточены под ботов; для Next.js очень тесно, домен/HTTPS под вопросом |
| **Свой ПК + Cloudflare Tunnel** | 0 ₽ | любой | любые | нет | не нужна | — | ⚠️ не хостинг: нужен постоянно включённый компьютер; бесплатные туннели из этой среды работали нестабильно |

### 2.2. Подробнее о главных кандидатах

#### Railway Free — лучший вариант без карты

- С **4 декабря 2026** бесплатный тариф даёт **$5 кредитов каждый месяц** (раньше $1), **без кредитной карты**.
- Лимиты Free: 1 проект, до 3 сервисов, до **1 vCPU / 0.5 ГБ RAM** на сервис, **1 volume 0.5 ГБ** на проект, 1 bucket 10 ГБ.
- Сервис «спит» через 5–10 минут без исходящего трафика и просыпается по запросу (холодный старт). Это позволяет укладываться в $5/мес при небольшом трафике; при круглосуточной активности 0.5 ГБ RAM + CPU съедят кредит быстрее.
- Ставки: RAM $10/ГБ·мес, CPU $20/vCPU·мес, volume ~$0.16/ГБ·мес, egress $0.05/ГБ.
- **Ограничения Free:** свой домен и выбор региона — только в 30-дневном триале; на Free остаётся домен `*.up.railway.app`. Если кредиты кончились — сервис останавливается до следующего месяца.
- Для проекта: Dockerfile уже есть, volume монтируется в `/app/data` (база + uploads). 0.5 ГБ хватит на демо-базу и несколько сотен фото; для реальной лиги с загрузками — впритык.
- Ссылки: [pricing](https://railway.com/pricing) · [changelog 04.12.2026](https://railway.com/changelog/2026-12-04-free-plan-5-dollars) · [docs Free plan](https://docs.railway.com/pricing/free-plan)

#### Fly.io Free — полноценный always-on за $0 в месяц (с картой)

- С 23.11.2026 у Fly.io снова есть Free plan: **$5 usage каждый месяц** после привязки карты (без карты — разовый $1 на 7 дней, машины глушатся через 5 минут).
- Что входит в $5: Machines, volumes, трафик, Sprites, один Managed Postgres Developer ($4/мес).
- Цены: `shared-cpu-1x` 256 МБ — **$2.19/мес**, 512 МБ — **$3.69/мес** (в iad/ewr; во Франкфурте ~$4.2), volume — **$0.15/ГБ·мес** (до 5 ГБ), исходящий трафик — $0.02/ГБ (США/Европа). Сборка образов и registry — бесплатно.
- Расчёт: 512 МБ + 1 ГБ volume = **$3.84/мес**, остаётся ~$1.16 на трафик (~58 ГБ) или 256 МБ + volume = $2.34.
- Есть always-on (без засыпания), `fly.dev`-домен и свой домен с бесплатным сертификатом (первые 10 — бесплатно), регионы на выбор.
- **Риск:** если usage превысит $5, организация автоматически переходит на Developer и **весь месяц тарифицируется по полной ставке** (не только превышение). Нужно следить за Billing и поставить лимиты/уведомления. Нужна иностранная карта.
- Ссылки: [Free plan](https://fly.io/docs/about/free-plan/) · [Resource pricing](https://fly.io/docs/about/pricing/)

#### Northflank Sandbox Free — самый щедрый (с картой)

- Бесплатно до **$20/мес ресурсов** на Northflank Cloud: 2 сервиса, 2 job, 1 база/аддон, always-on без сна, persistent volumes включены.
- Цены: CPU $0.01667/vCPU·час, RAM $0.00833/ГБ·час, диск $0.11657/ГБ·мес, egress $0.06/ГБ — всё списывается из $20.
- Сервис 0.5 vCPU / 1 ГБ обойдётся ~$12/мес + диск — с большим запасом в пределах $20. Есть Dockerfile → деплой из Git.
- **Условие:** «A valid payment method is required to help prevent abuse» — нужна действующая карта для верификации (иностранная).
- Ссылка: [northflank.com/pricing](https://northflank.com/pricing)

#### alwaysdata Free — 0 € навсегда, но с валидацией карты

- Тариф Free: **1 ГБ SSD, 256 МБ RAM, ¼ CPU**, 3 дня бэкапов, без рекламы, «навсегда».
- Поддерживается **Node.js 22, 24, 26** (и старее): в панели создаётся сайт типа Node.js с командой запуска; приложение слушает `HOST`/`PORT` из окружения.
- HTTPS Let's Encrypt, свой домен или `*.alwaysdata.net`, SSH/SFTP, cron, PostgreSQL/MySQL.
- Сайт останавливается через 30 минут без запросов и поднимается при следующем обращении (для лиги с периодическими заходами — нормально).
- **Важно:** при регистрации в декабре 2026 alwaysdata требует **валидировать банковскую карту** (без списания) — нужно проверить, пройдёт ли ваша карта во Франции.
- 256 МБ RAM может не хватить для `next build` — собирать лучше локально/в CI и загружать готовую сборку + `node_modules`, либо рассчитывать на холодный старт.
- Ссылки: [тарифы](https://www.alwaysdata.com/en/pricing/) · [Node.js в alwaysdata](https://help.alwaysdata.com/en/docs/web-hosting/languages/nodejs/configuration) · [лимиты](https://help.alwaysdata.com/en/docs/technical-specifications/limits/)

#### Oracle Cloud Always Free — максимум ресурсов, но сложный вход

- Always Free: **2 AMD micro** (1/8 OCPU, 1 ГБ RAM) или **Ampere A1 ARM: 2 OCPU / 12 ГБ** суммарно (в 2026 лимит урезан с 4/24), **200 ГБ** блочного хранилища, 20 ГБ object storage. Хватит на Docker Compose + запас.
- Нужна карта для верификации; домашний регион; ARM-ёмкости часто нет («out of host capacity»).
- **Idle reclamation:** Oracle может забрать инстанс, если за 7 дней 95-й перцентиль CPU < 20%, сеть < 20% и (для ARM) память < 20%. Для маленького сайта риск реален.
- Доступность регистрации и оплаты из РФ — под вопросом.
- Ссылка: [Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

#### Google Cloud Free Tier — e2-micro в США

- 1 невыгружаемая **e2-micro** (1 ГБ RAM) в `us-west1` / `us-central1` / `us-east1`, **30 ГБ standard persistent disk**, **1 ГБ исходящего трафика в месяц** (сверх — платно).
- Нужен биллинг-аккаунт с картой. Внешний IPv4-адрес может тарифицироваться отдельно (~$3.65/мес) — проверяйте калькулятор.
- Для сайта лиги 1 ГБ трафика/мес может хватить, но это самый узкий лимит; зато 1 ГБ RAM хватит и на сборку.
- Ссылка: [Google Cloud Free Tier](https://docs.cloud.google.com/free/docs/free-cloud-features)

#### HelioHost Free (Johnny)

- Некоммерческий хостер (Силиконовая долина), бесплатно: **1 ГБ диска**, безлимитный трафик, 200 ГБ памяти/день, 10k CPU/день, 5 доменов, Node.js, PostgreSQL/SQLite, Plesk.
- Бесплатные слоты на Johnny периодически закрываются (после пересборки сервера открылись, но «разбирают быстро»); альтернатива — Tommy за разовый донат $2.
- Без карты. Шеринг и суточные лимиты нагрузки; Node-приложение настраивается через Plesk.
- Ссылки: [heliohost.org](https://heliohost.org/) · [signup](https://heliohost.org/signup)

#### Waifly Free — бесплатный контейнер 24/7 (Париж)

- 300 МБ RAM, 30% CPU, 1 ГБ SSD, 1 сервер, MySQL, без карты; панель Pterodactyl, консоль, SFTP, без SSH/root.
- Поддерживает Node.js, Python, PHP, Nginx и др.; сервер останавливается, если 3 дня оффлайн.
- Бесплатный поддомен и SSL в прайсе указаны для платных тарифов; на Free, судя по всему, только IP:порт → для публичного сайта с HTTPS неудобно.
- Ссылка: [waifly.com/ru/free](https://waifly.com/ru/free)

#### Хостинги «для ботов» (Bothost, bot-hosting.net, ACLClouds)

- **Bothost** (РФ): 1 «бот», 0.25 vCPU, 256 МБ RAM, 0.5 ГБ SSD, бесплатно; панель, деплой из Git/архива, Docker. Ориентирован на Telegram/Discord/VK-ботов; публичный HTTP-сайт с доменом не предусмотрен.
- **bot-hosting.net**: 256 МБ RAM, 25% CPU, 512 МБ диска, 1 деплой, ручное продление, бэкапы раз в час (хранение 24 ч).
- **ACLClouds**: Node.js 20/22, 200 МБ диска, 256 МБ RAM, MySQL, HTTPS, сон через 15 минут (бесплатный тариф).
- Итог: теоретически можно запустить урезанную сборку, но 0.2–0.5 ГБ диска и статус «для ботов» делают их вариантом «на безрыбье».

---

## 3. Бесплатно, но не подходит без переделки

| Площадка | Бесплатный лимит | Почему не для нас |
|---|---|---|
| **Render Free** | 512 МБ RAM, сон через 15 мин (пробуждение ~1 мин), 750 инстанс-часов/мес | **эфемерный диск**: изменения файловой системы теряются при засыпании/деплое; persistent disk — только на платных (Starter $7/мес); free Postgres живёт 30 дней |
| **Koyeb Free** | 1 инстанс: 512 МБ RAM, 0.1 vCPU, 2 ГБ SSD, Франкфурт/Вашингтон | **нет volumes на Free**, сон через 1 час; 0.1 vCPU очень мало; Koyeb переходит к Mistral AI — тариф может измениться |
| **Back4App Containers Free** | 0.25 CPU, 256 МБ RAM, 100 ГБ трафика, США | с 15.09.2026 публичный URL на Free живёт **60 минут** после деплоя; постоянный URL — с $5/мес |
| **Leapcell Hobby** | 20 проектов, 100k вызовов/мес, 3 ГБ·ч compute, бесплатный PostgreSQL, 2 ГБ egress | serverless: нет постоянного локального диска под SQLite; нужна миграция на их PostgreSQL | 
| **Vercel Hobby / Netlify Free / Cloudflare Pages & Workers / Deno Deploy** | щедрые бесплатные лимиты для статики и функций | нет постоянной файловой системы; SQLite и uploads негде хранить. Путь — переезд на Turso/Neon/D1 + R2/S3 (Turso Free: 100 БД, 5 ГБ) — это переписывание слоя БД и загрузок |
| **Zeabur Free** | $0/мес | своих мощностей нет: только 1 «свой сервер» (BYO) |
| **Sevalla** | статика бесплатно (100 ГБ трафика, 600 мин сборки) | приложения — $20 кредитов на 1 месяц, далее от $5/мес |
| **Qoddi** | 3 статических сайта | динамические приложения — от $6/мес, нужна верификация картой |
| **Choreo (WSO2)** | 30-дневный триал | постоянного бесплатного тарифа больше нет |
| **Railway Hobby / Render Starter** | — | always-on и свои домены начинаются с ~$5–7/мес |

---

## 4. Если нужен просто статический сайт (HTML/CSS/JS)

Для `scripts/pz4_html` или лендинга без бэкенда бесплатны и отлично подходят:

- **GitHub Pages** — 1 ГБ на сайт, ~100 ГБ/мес, только статика, свой домен.
- **Cloudflare Pages** — 500 сборок/мес, безлимитный трафик, свой домен.
- **Netlify Free**, **Vercel Hobby**, **Render Static**, **Kinsta Static**, **DigitalOcean App Platform (3 статических приложения)**, **Surge**, **Neocities**, **Firebase Hosting**.
- Российские: **reg.cloud** (бесплатный виртуальный хостинг), **ihc.ru** (бесплатно для некоммерческих проектов) — но это PHP/статика, не Node.js.

---

## 5. Российские площадки

| Провайдер | Бесплатно? | Условия |
|---|---|---|
| **Amvera** | нет | Next.js, SQLite и Docker поддерживаются, но минимальный тариф «Пробный» — 170 ₽/мес (0.1 CPU, **100 МБ RAM** — для Next.js мало); реалистично «Начальный» — **290 ₽/мес** (0.25 CPU, 500 МБ RAM, 5 ГБ SSD). При регистрации дают 111 ₽ на баланс |
| **Timeweb Cloud** | нет | бесплатного тарифа нет; пробные периоды/гранты до 1 000 000 ₽ для проектов; VPS/App Platform — платно |
| **Yandex Cloud** | только грант | новым физлицам — стартовый грант **4000 ₽ на 60 дней** (ВМ 2×20% vCPU / 2 ГБ RAM ~1224 ₽ за 30 дней → примерно 3 месяца) |
| **VK Cloud** | только триал | пробный период 30 дней; приветственные бонусы физлицам — 5000 ₽ |
| **Cloud.ru** | нет для новых | бесплатная ВМ была бессрочной, но **с 30.06.2026 новым пользователям недоступна** |
| **reg.cloud** | временно | Free Tier: бесплатный облачный сервер **на 3 месяца** с первой активации; бесплатный виртуальный хостинг — только PHP/статика |
| **Beget / Sweb / Sprinthost / Hostiman / ihc.ru** | нет (или только PHP) | бесплатные тарифы — виртуальный хостинг PHP/MySQL, Node.js-приложений там нет |

**Итог по РФ:** бесплатного «навсегда» хостинга для Node.js + SQLite в России нет. Варианты: временно — гранты/триалы Yandex Cloud, reg.cloud, VK Cloud; постоянно и надёжно — Amvera от 290 ₽/мес или дешёвый VPS (Timeweb, reg.cloud, Aeza и др.) с Docker Compose.

**Если вы студент:** проверьте GitHub Student Developer Pack — там бывают кредиты DigitalOcean ($200), Azure ($100) и бесплатный домен; условия периодически меняются.

---

## 6. Рекомендации

| Ситуация | Что выбрать |
|---|---|
| **Нет иностранной карты, нужно бесплатно сейчас** | **Railway Free** (Docker + volume 0.5 ГБ, $5 кредитов/мес, сон 5–10 мин, домен `*.up.railway.app`). Запасной — **HelioHost Free** (если поймаете слот) |
| **Есть иностранная карта, нужно «как по-настоящему»** | **Fly.io Free** (512 МБ + 1 ГБ volume ≈ $3.84 из $5, always-on, свой домен) или **Northflank Sandbox** (до $20/мес ресурсов). Для максимального запаса — **Oracle Cloud Always Free** |
| **Нужно в России и надёжно** | платно: **Amvera** от 290 ₽/мес или VPS с Docker Compose (~200–400 ₽/мес); временно бесплатно — грант Yandex Cloud / reg.cloud Free Tier (3 мес) |
| **Только показать демо, данные не жалко** | Render Free / Koyeb Free (через 15 мин/1 час засыпают, база сбрасывается) |
| **Готовы переписать БД и загрузки** | Vercel/Cloudflare + Turso/D1 + R2/S3 — всё бесплатно, но это отдельный этап разработки |

### Чек-лист деплоя (подходит для Railway / Fly / Northflank)

1. Репозиторий на GitHub (сейчас remote не настроен).
2. Хостинг собирает `Dockerfile` (Node 24 + `next build`).
3. Volume/диск монтируется в `/app/data`; переменные окружения:
   - `DATA_DIR=/app/data`
   - `AUTH_SECRET` — новый, ≥ 32 символов (не тот, что локально!)
   - `APP_URL=https://<полученный-домен>`
   - `AUTO_SEED=true` (первый запуск наполнит пустую базу)
   - `DEMO_HINTS=false`, `PAYMENT_PROVIDER=demo`
   - `CRON_SECRET`, `PAYMENT_WEBHOOK_SECRET` — сгенерировать
   - опционально `VK_TOKEN`, `RESEND_API_KEY`, `STRIPE_*`
4. Проверить `GET /api/health`, главную, вход сотрудника по новому коду из `data/seed-credentials.txt` (после первого старта).
5. Настроить внешний cron: `POST https://<домен>/api/cron/season` с `x-cron-secret`.
6. Сделать резервную копию: `npm run backup` (или скачать volume).

---

## 7. Источники

- Railway: <https://railway.com/pricing> · <https://railway.com/changelog/2026-12-04-free-plan-5-dollars> · <https://docs.railway.com/pricing/free-plan>
- Fly.io: <https://fly.io/docs/about/free-plan/> · <https://fly.io/docs/about/pricing/>
- Northflank: <https://northflank.com/pricing>
- alwaysdata: <https://www.alwaysdata.com/en/pricing/> · <https://help.alwaysdata.com/en/docs/web-hosting/languages/nodejs/configuration> · <https://help.alwaysdata.com/en/docs/technical-specifications/limits/>
- Oracle Cloud: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm>
- Google Cloud: <https://docs.cloud.google.com/free/docs/free-cloud-features>
- HelioHost: <https://heliohost.org/> · <https://heliohost.org/signup>
- Waifly: <https://waifly.com/ru/free>
- Bothost: <https://bothost.ru/free-hosting>
- ACLClouds: <https://aclclouds.com/ru/web-hosting/nodejs>
- bot-hosting.net: <https://bot-hosting.net/ru/nodejs-hosting>
- Render: <https://render.com/docs/free>
- Koyeb: <https://www.koyeb.com/docs/reference/instances> · <https://koyeb.com/docs/run-and-scale/scale-to-zero>
- Back4App: <https://www.back4app.com/pricing/container-as-a-service> · <https://back4app.com/blog/deploy-node-app-dockerfile-back4app>
- Leapcell: <https://leapcell.io/pricing> · <https://docs.leapcell.io/limit>
- Zeabur: <https://zeabur.com/docs/en-US/pricing/free-plan>
- Sevalla: <https://sevalla.com/application-hosting/pricing/>
- Qoddi: <https://qoddi.com/pricing>
- Amvera: <https://docs.amvera.ru/general/price.html>
- Yandex Cloud: <https://yandex.cloud/ru/all-offers>
- VK Cloud: <https://cloud.vk.ru/bonus>
- Cloud.ru: <https://cloud.ru/docs/virtual-machines/ug/topics/overview__free-tier>
- reg.cloud Free Tier: <https://reg.cloud/services/free-tier>
- Turso (если переезжать на внешнюю БД): <https://turso.tech/pricing>
