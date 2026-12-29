# CONTEXT_HANDOFF — «ТАЙМ ВРЕСТ» (футбольная лига 6×6)

> Файл передачи контекста для продолжения работы в новом чате без вопросов. Актуален на 30.12.2026.

## 1. Где находится проект

- Корень: `C:\Users\user\Documents\Проект по умолчанию\time-wrest` (далее — `<root>`).
- Стек: **Next.js 16.5 (App Router) + React 19 + TypeScript 5.9 + SQLite через встроенный `node:sqlite`** (без нативных зависимостей), CSS-дизайн-система (Oswald + Montserrat через `@fontsource`), Zod 4, bcryptjs, lucide-react.
- Node: требуется ≥ 22.5 (проверено на 26.15.1; Node в этой среде лежит в `C:\Program Files\nodejs`, не всегда есть в PATH PowerShell — добавляйте `$env:PATH = "C:\Program Files\nodejs;$env:PATH"`).
- ТЗ: `C:\Users\user\Desktop\TZ_football_site.docx` (извлечённый текст: `C:\Users\user\AppData\Local\Temp\opencode\tz_text.txt`, если ещё существует).
- База и загрузки: `<root>\data\` (`timewrest.db`, `uploads/`, `seed-credentials.txt`, `admin-codes.log`). Не коммитятся (`.gitignore`).
- `.env.local` уже создан локально (`AUTH_SECRET`, `APP_URL=http://localhost:3000`, `PAYMENT_PROVIDER=demo`, `PAYMENT_WEBHOOK_SECRET`, `CRON_SECRET`, `DEMO_HINTS=true`). В git не попадает; шаблон — `.env.example`.

## 2. Как запустить и проверить

```powershell
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
cd "C:\Users\user\Documents\Проект по умолчанию\time-wrest"
npm.cmd run seed        # пересоздать демо-БД и получить свежие коды сотрудников (data/seed-credentials.txt)
npm.cmd run dev         # http://localhost:3000 (predev выполняет ensure-db)
# или production:
npm.cmd run build; npm.cmd run start
npm.cmd test            # 43 юнит/интеграционных теста (Vitest) — проходят
npm.cmd run test:e2e    # 35 E2E-шагов против запущенного сервера (Edge/Chrome); меняет БД → после прогона reseed
npm.cmd run typecheck   # tsc --noEmit — без ошибок
```

Демо-доступы — в `README.md` (раздел «Демо-доступы») и `data/seed-credentials.txt`. Кратко:
- гость `guest@timewrest.ru / Guest123!`; игрок-капитан «Шторма» `player@timewrest.ru / Player123!`; свободный агент `free@timewrest.ru / Player123!`; капитан «Атланта» `p33@timewrest.ru / Player123!`;
- суперадмин: логин `admin / Admin123!` + одноразовый код из `data/seed-credentials.txt` (новый: `npm.cmd run admin:code -- admin`, пишется в `data/admin-codes.log`);
- модератор: `moderator / Moder123!` + свой код.

## 3. Архитектура и ключевые файлы

- `src/lib/schema.ts` — вся схема БД (33 таблицы: все сущности из ТЗ + ревизии, приглашения, заявки, согласия, письма). `src/lib/db.ts` — обёртка `node:sqlite`: `get/all/run/withTx` (вложенные транзакции через SAVEPOINT), `dropAllTables`, `closeDb`. `DB_PATH`/`DATA_DIR` читаются при каждом обращении (удобно для тестов).
- `src/lib/scoring.ts` — чистый движок очков (без БД): `computePlayerPoints`, `computeStandardTeamPoints`, `computeRatingTeamPoints`, `replayTeamPoints`, `tournamentBonuses`, `comparePlayers/compareTeams`, `validateMatch`, `DEFAULT_RULES` (коэффициенты по ТЗ 5.1).
- `src/lib/ratings.ts` — `recalculateSeason(seasonId)`: транзакционный пересчёт (матчи хронологически → переносы в рейтинге → игроки/команды → бонусы завершённых турниров → запись `match_team_points`, `match_player_points`, `player_ratings`, `team_ratings`). Вызывается из сохранения/удаления/отката матча, финализации турнира, изменения «Досье», ролловера сезона.
- `src/lib/matches.ts` — `saveMatch`, `deleteMatch` (мягкое удаление), `rollbackMatch`, `getMatchSnapshot`; ревизии в `match_revisions`, аудит, валидация составов/событий.
- `src/lib/season.ts` — `ensureCurrentSeason` (авто-ролловер по дате), `rolloverSeason` (архив в `season_archives`, трофеи `season_award` топ-3 команд/игроков, новый сезон на 3 мес., продление дедлайнов режимов на 30 дней), `getActivePlayerStandings/getActiveTeamStandings`, `seasonNameFor` (Ноя–Фев = «Зима YYYY/YY», Мар–Май = «Весна», Июн–Авг = «Лето», Сен–Окт = «Осень»).
- `src/lib/auth.ts` — bcrypt (11), JWT HS256 (сессия в httpOnly-cookie `tv_session`, `token_version`), тикет сотрудника (5 мин, `tv_staff_ticket`), одноразовые коды (`TW-XXXX-XXXX`, хранится HMAC-хэш, генерация отзывает старые, гасится при успешном входе), `getSessionUser` (React `cache`), `assertUser/assertStaff/assertPermission`.
- `src/lib/permissions.ts` — уровни: `superadmin` (всё), `admin` (всё кроме `rules.manage`, `season.manage`, создания суперадминов), `moderator` (только `news.manage`). `ADMIN_NAV` — меню админки.
- `src/lib/teams.ts` — создание команды, заявки, приглашения, лимиты (6 основа + 2 запасных, 8 всего), один игрок = одна команда, передача капитанства, выход/расформирование, `adminRemoveMember` (авто-передача капитанства). При вступлении любым способом все прочие pending-заявки/приглашения игрока отменяются.
- `src/lib/modes.ts` — запись в режимы (`registerTeamInMode`: капитан, ≥6 игроков, дедлайн, слоты, дубликаты; для турнира — открытый турнир сезона), отмена.
- `src/lib/tournaments.ts` — создание/обновление турниров, `finalizeTournament` (снимок составов в `tournament_results.roster_json`, трофеи `monthly_cup`, пересчёт; повторный вызов перезаписывает без дублей).
- `src/lib/payments.ts` — донаты: `createDonation` (demo или Stripe Checkout Session), `markDonationPaid` (идемпотентно, чек в `emails`), `verifyStripeSignature`, `verifyDemoWebhookSignature`. Демо-оплата: `POST /api/donations/[publicId]/demo-pay`. Webhook: `/api/payments/webhook/stripe` и `/api/payments/webhook/demo`.
- `src/lib/sponsors.ts`, `src/lib/users.ts`, `src/lib/captcha.ts`, `src/lib/rate-limit.ts`, `src/lib/uploads.ts` (magic bytes, без SVG), `src/lib/mailer.ts` (Resend или журнал `emails`), `src/lib/audit.ts`, `src/lib/settings.ts` + `src/lib/settings-defs.ts` (клиент-безопасные константы), `src/lib/schemas.ts` (Zod-схемы матча/новости для API — не экспортировать схемы из `route.ts`, Next 16 запрещает лишние экспорты!), `src/lib/api.ts` (`route()` — CSRF Origin-check + обработка ошибок), `src/lib/errors.ts`.
- `src/lib/data.ts` — серверные выборки для страниц (новости, главная, топы с фильтрами/архивом, режимы, профили, матч, поддержка), `searchFreePlayers`. Типы для клиента — `src/lib/account-types.ts`, `src/lib/format.ts` (клиент-безопасные форматирование/даты МСК/словари).
- `src/lib/seed.ts` + `scripts/seed-assets.ts` — генерация демо-БД и SVG-графики (гербы 8 команд, 7 обложек, 6 логотипов спонсоров) в `public/media/…`. Сид: 8 команд по 8 игроков, 1 свободный агент, 2 админа, 3 гостя, архивный сезон 1 (2 кубка, награды), активный сезон 2 (25 завершённых матчей: 14 «Игра», 7 «Рейтинг», 4 «Кубок декабря»; 4 запланированных; рейтинги пересчитаны), «Кубок января» в статусе registration (5 команд), 7 новостей (6 опубликовано + черновик), лайки (целевые 23/31/38/17/12/20 — шаг 3 взаимно прост с 70 пользователями), 5 спонсоров, 5 заявок, 3 доната, аудит.
- Страницы: `src/app/**` (главная, новости, режимы, топы, зал славы, профили, матч, поддержка+checkout, вход/регистрация/восстановление, правила, контакты, privacy/terms/consent, 404/error, sitemap/robots/manifest, `/admin/*` — 16 разделов). Все страницы динамические (`export const dynamic = 'force-dynamic'` в `src/app/layout.tsx`).
- Компоненты: `src/components/**` — `Header/HeaderClient` (порталы для мобильного меню и модалок, т.к. `backdrop-filter` у шапки ломает fixed-потомков), `SupportButton`, `CookieBanner`, `LikeButton`, `NewsCard`, `MatchListItem`, `SponsorTiles`, `ModesClient`, `account/*` (AccountClient, TeamTab, SettingsTab), `admin/*` (AdminShell, MatchEditor, MatchesAdminList, NewsAdminList/NewsEditor, TeamsAdmin, PlayersAdmin, UsersAdmin, StaffAdmin, ModesAdmin, RulesAdmin, SponsorsAdmin, SeasonsAdmin).
- API: `src/app/api/**` (~35 route-хендлеров). Соглашение: динамические параметры в Next 16 — `params: Promise<{id:string}>`; обёртка `route<{id:string}>(async (req, { params }) => …)`; на мутирующих запросах проверяется Origin; права — `assertPermission(user, perm)`.
- `/uploads/[...path]` раздаёт файлы из `DATA_DIR/uploads` с MIME по расширению и защитой от path traversal. `/api/health` — health-check. `/api/cron/season` — планировщик с `CRON_SECRET`.
- `next.config.ts` — заголовки безопасности (CSP, HSTS в prod и т. д.), `images.unoptimized`; `output: 'standalone'` убран, чтобы `next start` работал без предупреждений (Docker запускает `npx next start`).

## 4. Важные принятые решения

1. **SQLite (node:sqlite)** вместо PostgreSQL — автономность и бесплатность; слой БД изолирован в `db.ts` (для перехода на Postgres нужно переписать `db.ts` и SQL-запросы; схема в `schema.ts` совместима по смыслу).
2. **Валюта** — ₽ по умолчанию (`settings.currency/currency_symbol` меняются в «Досье»). **Платежи** — демо-провайдер + Stripe (Checkout + webhook). **Письма** — журнал `emails` + опциональный Resend.
3. **Баллы**: победа/ничья — только игрокам стартовой шестёрки; участие — всем заявленным; сухой матч — GK/DEF из заявки (включая запасных) и команде; рейтинговый матч — перенос `min(25, 5+2×разница)` от проигравшего (не ниже 0), победитель получает `1 + перенос`, при ничьей обеим `1+2`; турнир: команды +100/+60/+30, игроки +10/+6/+3, чемпиону дополнительно трофей +15/+10; призовые места и трофей — по текущему составу на момент финализации (снимок в `roster_json`).
4. **Тай-брейки**: игроки — очки→голы→ассисты→меньше матчей→имя; команды — очки→трофеи→разница→забитые→имя.
5. **Удаление аккаунта** обезличивает игрока (`Удалённый игрок #N`, `user_id=NULL`), сохраняя историю матчей; капитан с составом >1 не может удалиться/уйти без передачи капитанства.
6. **Одноразовые коды сотрудников**: HMAC-хэш в БД, срок не ограничен (до использования), новый код отзывает старые; после входа сотрудник может сам сгенерировать новый в кабинете (кнопка в обзоре аккаунта).
7. **Архив сезонов**: снимок (`snapshot_json`) — источник правды для архивных топов; рейтинги архивного сезона в `player_ratings/team_ratings` не пересчитываются (кроме случая, когда турнир архивного сезона «раззавершили» — тогда пересчёт затронет и его таблицы, но архивный снимок останется прежним).
8. **Next.js 16**: `middleware` не используется; проверка прав в layout/страницах/API. `next dev` генерирует `AGENTS.md` и правит `tsconfig.json` — это нормально.
9. **Тесты**: юнит-тесты используют временную БД (`DB_PATH` в `os.tmpdir()`), E2E работают против запущенного сервера и меняют данные (после — `npm run seed`). В E2E проверки текста идут по `textContent` (CSS `text-transform: uppercase` меняет `innerText`).

## 5. Состояние проверки

- `tsc --noEmit` — успешно.
- `npm test` — **43/43** (файлы `tests/unit/scoring.test.ts`, `misc.test.ts`, `domain.test.ts`).
- `npm run build` — успешно (Next 16.5.3, Turbopack).
- `npm run test:e2e` — **35/35** на dev и на production-сборке (Edge headless). Сценарии перечислены в README.
- Визуально проверены скриншоты главной (desktop/mobile), топов, режимов, команды, матча, аккаунта капитана, редактора матча, админки (см. `tests/e2e/screenshots/`, папка в `.gitignore`).

## 6. Что осталось / следующие шаги

1. **Публичный деплой** (не выполнен, т. к. нет доступа к хостинг-аккаунтам): залить репозиторий на GitHub → Render Blueprint (`render.yaml`, нужен план с persistent disk) или VPS с `Dockerfile`/`docker-compose.yml`; задать `APP_URL`, `AUTH_SECRET`, `CRON_SECRET`; добавить `RENDER_DEPLOY_HOOK_URL` в секреты GitHub для автодеплоя. Проверить HTTPS и `https://<домен>/api/health`.
2. **Реальные интеграции (опционально)**: ключи Stripe (`PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, вебхук на `/api/payments/webhook/stripe`), `RESEND_API_KEY`/`MAIL_FROM` для писем; при необходимости — ЮKassa (новая ветка в `createDonation` + webhook с проверкой подписи).
3. **Прод-усиление**: вынести rate limit в Redis при нескольких инстансах; настроить внешний мониторинг ошибок (Sentry и т. п.); регулярные `npm run backup` + копирование `DATA_DIR/uploads`; при желании — PostgreSQL (Neon/Supabase) и хранение файлов в S3/Cloudinary.
4. **Опциональные доработки из ТЗ**: английский/латышский языки (сейчас только RU), TOTP-2FA для админов (сейчас 2FA = пароль + одноразовый код), публичная страница `/matches` со списком всех матчей (сейчас матчи доступны из режимов, профилей и новостей).
5. **После любых изменений кода**: `npm run typecheck && npm test && npm run build`, затем (при необходимости) `npm run test:e2e` и `npm run seed` для чистой демо-базы.

## 7. Частые проблемы

- **PowerShell не видит npm/node** — добавьте `$env:PATH = "C:\Program Files\nodejs;$env:PATH"` и вызывайте `npm.cmd` (npm.ps1 блокируется ExecutionPolicy).
- **`BOM` в JSON/TS** — не создавайте файлы через `Set-Content -Encoding UTF8` (PS 5.1 добавляет BOM); используйте инструмент записи файлов.
- **Клиентский компонент импортирует серверный модуль** → ошибка `node:sqlite` в app-client. Клиент-безопасные константы держите в `format.ts`, `settings-defs.ts`, `scoring.ts`, `account-types.ts`.
- **Передача данных из серверного компонента в клиентский** — только plain-объекты/массивы (объекты из `node:sqlite` имеют null-прототип → маппите в новые объекты; ошибка «Only plain objects…»).
- **`next start` + `output: standalone`** — несовместимы; `output: standalone` отключён.
- **Старые коды сотрудников** после reseed недействительны: `npm run seed` печатает новые и пишет в `data/seed-credentials.txt`.
