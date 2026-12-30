# ПЕРЕДАЧА КОНТЕКСТА · сайт футбольной лиги «ТАЙМ ВРЕСТ» (6×6)

> **Как использовать:** вставь этот документ целиком в начало нового чата — этого достаточно, чтобы продолжить работу без дополнительных объяснений. Актуально на **30.12.2026** (после второго этапа: редизайн, карточки игроков, кроссплатформенность). Общение с пользователем — на русском. Единственное незакрытое организационное звено — публикация в интернете (нужны аккаунты пользователя).

## 1. Коротко: что сделано и на чём остановились

**Этап 1 (завершён ранее):** по ТЗ `C:\Users\user\Desktop\TZ_football_site.docx` сделан сайт лиги 6×6 «TIME WREST»: публичная часть, личный кабинет, админ-панель, очки/рейтинги, сезоны/турниры/архив, донаты и спонсорство, 152-ФЗ/GDPR-блок, SEO, уведомления ВК, тесты, документация, конфиги деплоя. См. `README.md` (полная документация).

**Этап 2 (выполнен в этой сессии, по новому запросу пользователя):**
1. **Карточка игрока в стиле FIFA/FC** в профиле `/players/[id]` — вместо строки «фото + текст»: коллекционная карточка с OVR, позицией, номером-водяным знаком, аватаром/фото, именем, клубом, 6 показателями (голы, ассисты, игры, очки, победы, MVP), серией (TOTW / Gold / Silver / Bronze) и подписью сезона.
2. **Кроссплатформенность (десктоп + мобильный)**: адаптивность всех публичных, кабинетных и админ-страниц проверена на 1440×900, 390×844 и 360×740; исправлены переполнения, увеличены зоны нажатия, поля 16px (без зума iOS), модалки на `100dvh` + safe-area; добавлены PWA-иконки 192/512, apple-touch-icon, shortcuts в manifest.
3. **Смена стиля сайта**: из двух референсов пользователя выбран **второй** — индустриальный минимализм (тёмный металл/графит + оранжевые акценты, квадратные иконки, подписи в скобках `[ раздел ]`, нумерованные шаги `[ 01 ]`, аккордеон FAQ с оранжевым плюсом). Он ближе к футбольной лиге и солиднее для спонсоров, чем неоновый «киберпанк» из первого референса. Стиль назван **«Индустриальный графит»**.

**Проверки на момент передачи:**
- `npm run typecheck` — чисто.
- `npm test` — **62/62** (50 тестов этапа 2: 43 старых + 7 на карточку игрока; +12 тестов заявок в лигу `tests/unit/league-applications.test.ts`).
- `npm run build` — успешно (Next.js 16.5.3).
- `npm run test:e2e` — **37/37** (35 базовых + проверки карточки/FAQ/шагов/мобильной вёрстки + шаг «Заявка на вступление в лигу»).
- Визуальный аудит: все публичные страницы + кабинет + админка на 1440×900, 390×844 и 360×740 — **горизонтального скролла и ошибок консоли нет**.
- После E2E и скриншотов БД пересоздана: `npm run seed` (чистая демо-база). Сервер `next start` запущен на `http://localhost:3000` (отвечает 200, `/api/health` — ok).
- Скриншоты в `docs/screenshots/` полностью обновлены под новый стиль (+ `player-card.png`, `player-card-mobile.png`).

## 2. Где что лежит

- Корень проекта (`<root>`): `C:\Users\user\Documents\Проект по умолчанию\time-wrest`.
- ТЗ: `C:\Users\user\Desktop\TZ_football_site.docx` (выжимка: `C:\Users\user\AppData\Local\Temp\opencode\tz_text.txt`, может быть уже удалена).
- `README.md` — полная документация (разделы: быстрый старт, демо-доступы, что реализовано + блок «Дизайн, карточка игрока и кроссплатформенность», технологии, роли, очки, сезоны, донаты, безопасность, тестирование, скрипты, переменные окружения, деплой, структура, решения по открытым вопросам ТЗ).
- `CONTEXT_HANDOFF.md` — этот документ.
- `AGENTS.md` — правила Next.js 16 (читать `node_modules/next/dist/docs/` перед работой с API Next 16).
- `src/app/globals.css` — вся дизайн-система «Индустриальный графит» (~2500 строк, переписана с нуля).
- `src/lib/player-card.ts` — OVR/серии/показатели карточки (чистые функции). `src/components/PlayerCard.tsx` — карточка. `src/components/FaqAccordion.tsx` — FAQ-аккордеон (клиентский).
- `src/app/players/[id]/page.tsx` — профиль игрока с карточкой (секция `.player-showcase`, карточка `.pl-card`).
- `src/app/page.tsx` — главная: hero + «Матчи лиги» + «Лидеры сезона» + «Как попасть в игру» (3 шага) + «Частые вопросы» (ответы про очки считаются из «Досье»: `getRulesData().map`) + «Наши спонсоры».
- `src/components/Logo.tsx`, `public/favicon.svg` — новый логотип (оранжевый скошенный квадрат с TW), подпись «лига 6×6» (не «время борьбы» — E2E запрещает этот слоган на главной).
- `public/og-image.png` (1200×630), `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png` — новые ассеты; `src/app/manifest.ts` — PWA (иконки, shortcuts), `src/app/layout.tsx` — Inter + Oswald, OG/Twitter-мета, `appleWebApp`, `viewportFit: 'cover'`, themeColor `#0c0d0f`.
- `public/media/` — SVG-графика, перегенерирована сидом в новой гамме (обложки новостей графит/оранжевый/золото, логотипы спонсоров; гербы команд сохранили клубные цвета).
- `data/` — БД, загрузки, `seed-credentials.txt` (не в git). `backups/` — копии БД. `docs/screenshots/` — 19 актуальных скриншотов.
- `tests/unit/` — `scoring.test.ts`, `misc.test.ts`, `domain.test.ts`, `player-card.test.ts`; `tests/e2e/run.ts`.

## 3. Как запустить, остановить и проверить

```powershell
$env:PATH = "C:\Program Files\nodejs;$env:PATH"   # Node 26.15.1 в C:\Program Files\nodejs, в PATH PowerShell может отсутствовать
Set-Location 'C:\Users\user\Documents\Проект по умолчанию\time-wrest'
npm.cmd run seed        # пересоздать демо-БД + свежие коды сотрудников (data/seed-credentials.txt) + SVG-графику
npm.cmd run dev         # dev-сервер (predev: ensure-db), http://localhost:3000
# или production:
npm.cmd run build
npm.cmd run start
npm.cmd run typecheck   # tsc --noEmit
npm.cmd test            # 62 теста (Vitest), ~1–3 с
npm.cmd run test:e2e    # 37 E2E-шагов против запущенного сервера (Edge/Chrome); МЕНЯЕТ БД → после прогона reseed
npm.cmd run admin:code -- admin   # новый одноразовый код сотрудника (консоль + data/admin-codes.log)
npm.cmd run backup      # копия БД в backups/
npm.cmd run season:rollover [-- --force]
```

- В PowerShell всегда `npm.cmd` (npm.ps1 блокируется ExecutionPolicy).
- Сервер на момент передачи уже запущен на порту 3000 (`next start`, production-сборка, запущен с env `COOKIE_SECURE=false`). Перезапуск: убить процесс на порту 3000 (`Get-NetTCPConnection -LocalPort 3000 -State Listen` → `taskkill /PID <pid> /T /F`) и снова `npm.cmd run start`.
- Фоновые shell-задачи в этом окружении могут завершаться вместе с ходом ассистента — если сайт не открывается, просто перезапустить сервер. Удобно запускать сервер в фоне (`background: true`) и в том же ходе делать проверки; после `npm run build` старый процесс нужно останавливать (Windows блокирует файлы `.next`).
- `COOKIE_SECURE=false` — только для HTTP-демонстрации (туннель/локальная сеть). На `localhost` и в продакшене с HTTPS переменную не задавать. В `.env.local` её нет.
- После `npm run test:e2e` обязательно `npm run seed`.
- `E2E_BROWSER_PATH` / `E2E_BASE_URL` — переопределение браузера/адреса для E2E.

## 4. Демо-доступы (после финального `npm run seed`)

- Гость: `guest@timewrest.ru` / `Guest123!`; другие гости `guest2@`, `guest3@`.
- Игрок-капитан «Шторма»: `player@timewrest.ru` / `Player123!` (Максим Волков, #10, FWD — карточка TOTW, OVR 90).
- Свободный агент: `free@timewrest.ru` / `Player123!` (Артём Лебедев, 0 матчей — бронзовая карточка, OVR 50).
- Капитан «Атланта»: `p33@timewrest.ru` / `Player123!`; игроки `p02@…p64@timewrest.ru` / `Player123!`.
- **Суперадмин/админ (единый уровень доступа, полный):** код **`TW-S4MV-K4CV`**, логин `admin`, пароль `Admin123!`.
- **Второй администратор:** код **`TW-LV7C-YHQJ`**, логин `admin2`, пароль `Admin123!`.
- Коды одноразовые, генерируются при сидинге → `data/seed-credentials.txt`. Новый: `npm.cmd run admin:code -- admin`. Вход сотрудника: `/login` → «Вход для работников» → код → логин/пароль.
- Примеры игроков для проверки карточек: `/players/1` (Волков, TOTW 90), `/players/9` (Орлов, TOTW 89), `/players/2` (вратарь Ершов, Gold 80), `/players/64` (Абрамов, Bronze 51), `/players/65` (свободный агент, Bronze 50).

## 5. Что реализовано в этапе 2 (подробно)

### 5.1. Стиль «Индустриальный графит» (выбран референс №2)
- **Палитра:** фон `#0c0d0f` + тонкая чертёжная сетка 72px (`body`), панели `#121417`–`#191b1e`, границы `rgba(255,255,255,.09)` / `.2`, сигнальный оранжевый `#ff6a1a` (hover `#ff823c`, soft `#ff9a5e`, тёмный текст на оранжевом `#0d0e10`), тёплый белый `#f4f3ef`, серые `#b0b1ac/#8a8c91/#63666b`, функциональные green `#55c690`, amber `#f0b954`, red `#ff5d5d`.
- **Совместимость токенов:** старые имена переменных (`--navy-*`, `--graphite-*`, `--silver-*`, `--blue-*`, `--burgundy-*`) сохранены и переназначены (blue/burgundy → оранжевая шкала), `--cut/--cut-sm/--cut-tr: none` (прямые углы).
- **Типографика:** `--font-display` и `--font-body` = **Inter** (400/500/600/700/800, кириллица+латиница, `@fontsource/inter`), `--font-cond` = **Oswald** (500/600/700) для цифр, OVR, счёта, бренда, `[ 01 ]`. Montserrat удалён из зависимостей. Заголовки h1–h5 — Inter 700, sentence case (без `text-transform: uppercase`), трекинг −0.02…−0.035em.
- **Характерные элементы референса №2:** eyebrow-подписи в скобках `[ Расписание ]` (CSS `::before/::after`, оранжевые скобки); `.bracket-note` (`[ FAQ ]`, `01 — 03`); оранжевые квадратные иконки 42×42 в шагах; счётчики `[ 01 ]`, `[ 02 ]` в плитках режимов и шагах; FAQ-аккордеон: строка вопроса + оранжевая квадратная кнопка с `Plus`, при раскрытии плюс поворачивается на 45°; футер-заголовки `[ Лига ]`; кнопки — прямоугольные, primary оранжевая с тёмным текстом, secondary прозрачная с тонкой рамкой / белая; hero — тёмное поле с сеткой, крупный `TIME` (белый) + `WREST` (оранжевый) Inter 800, без градиентов и скошенных букв.
- **Логотип:** оранжевый скошенный квадрат (chamfer) с тёмным курсивным `TW` (Oswald) + `TIME WREST` (Inter 800) и подпись «лига 6×6». Favicon и иконки PWA/OG — в том же стиле.
- **Компоненты, затронутые стилем:** все (CSS-токены + переписанные блоки): шапка, hero, панель матча с уголками-скобками, карточки, таблицы, формы (инпуты `1rem`, фокус оранжевый), табы/пилюли (активные — оранжевые с тёмным текстом), подиум и бейджи рангов, профили, подвал, модалки (фон `#15171a`, `100dvh`), cookie-баннер, кабинет, админка (боковое меню, `.admin-card`, `.kpi`, `.seg-btn--on` — оранжевая, `--on-sub` — светлая), редактор матча, 404, документы.
- **Инлайн-цвета в компонентах** заменены на новую палитру (HeaderClient — фон меню, AccountClient — баннеры, LoginFlow/SupportButton — иконки, StaffAdmin, RegisterForm, hall-of-fame, support, contacts, admin/audit и др.).
- `scripts/seed-assets.ts` и `src/lib/seed.ts`: темы обложек новостей и акценты переведены в графит/оранжевый/золото; вся графика перегенерирована `npm run seed`.
- Новые файлы стиля: `.pl-card*` (карточка), `.player-showcase*`, `.steps/.step-card*`, `.faq*`, `.bracket-note`, `.section-head--compact/__aside`, `.section-title--sm`.

### 5.2. Карточка игрока (FIFA-стиль)
- **Модель** `src/lib/player-card.ts`:
  - `PlayerCardStats` (position, matches, goals, assists, points, wins, draws, losses, mvp, cleanSheets, yellowCards, redCards, trophies, rank, totalPlayers).
  - `computeOverall(stats)`: при `matches = 0` → 50. Иначе нормирует на матч: голы (макс 1.6), ассисты (0.7), очки (11.5), победы (1.0), MVP (0.35), сухие матчи (0.45, только для GK/DEF). Взвешенная сумма (веса по позициям, сумма = 1): FWD 0.42/0.12/0.22/0.09/0.15/0; MID 0.18/0.34/0.24/0.10/0.14/0; DEF 0.04/0.10/0.24/0.14/0.10/0.38; GK 0/0/0.20/0.20/0.05/0.55. `overall = clamp(round(50 + composite × 0.48), 50, 99)`.
  - `tierForOverall`: ≥85 `totw` («Команда недели»), ≥76 `gold`, ≥66 `silver`, иначе `bronze`.
  - `buildPlayerCardModel`: overall, tier, tierLabel (TOTW/GOLD/SILVER/BRONZE), tierTitle, positionCode (`POSITION_SHORT`: ВРТ/ЗАЩ/ПЗЩ/НАП), 6 показателей в порядке: Голы, Ассисты, Игры, Очки, Победы, MVP; rates (голы/ассисты/очки за матч, % побед).
  - Распределение в демо-базе (65 игроков): 2 TOTW (Волков 90, Орлов 89), 5 Gold, 18 Silver, 40 Bronze.
- **Компонент** `src/components/PlayerCard.tsx` (серверный, без хуков): `<article class="pl-card" data-tier data-testid="player-card" aria-label="…">`; слои: `__bg` (градиент, радиальное свечение, диагональные полосы, геометрические фигуры), `__frame` (внутренняя рамка с cut-углами), `__top` (OVR + подпись + позиция-бейдж + герб клуба), `__portrait` (огромный номер-водяной знак + круглый аватар с инициалами или фото), `__plate` (имя капсом + капитанская «К» + клуб + номер), `__stats` (2×3), `__foot` (бейдж серии + сезон). Форма карточки — `clip-path` с срезанными углами (30px), hover-подъём + свечение + пробегающий блик (`::after`), уважает `prefers-reduced-motion`. Размеры — контейнерные `cqw` (`container-type: inline-size`), поэтому карточка одинаково выглядит на 360px и 390px.
- **Серии:** `totw` — графит + огненно-оранжевый градиент и оранжевый OVR; `gold` — тёмное золото; `silver` — сталь/серебро; `bronze` — медь/бронза.
- **Профиль** `/players/[id]` перестроен: секция `.player-showcase` (сетка: карточка слева 390px + инфо справа; на <940px — в столбец, карточка сверху): карточка + пояснение OVR, eyebrow «Профиль игрока», h1 имя, теги (позиция, номер, капитан, место в рейтинге, «в лиге с»), ссылка на команду с гербом, био, 4 KPI (очки сезона, место в рейтинге «из N», гол+пас за матч, % побед), `AdminPlayerQuickEdit` (только при праве `teams.manage`), кнопки. Ниже — заголовок «Статистика сезона», 8 `.stat-box`, строка В-Н-П/карточки, затем две колонки: последние матчи + история в архивных сезонах; спонсоры, трофеи, карьера. Классы `.stat-box` и `h1` сохранены для E2E.
- **Тесты:** `tests/unit/player-card.test.ts` — 7 тестов (новичок 50/bronze; бомбардир → 90/totw; вратарь сильнее полузащитника с теми же очками за счёт сухих матчей → gold; защитник получает бонус за сухие; пороги серий; состав и подписи 6 показателей; защита от абсурдных значений/NaN/отрицательных матчей).
- E2E-проверки: `.pl-card` на `/players/1` (TOTW, OVR, Голы/Ассисты/Очки, 4 KPI), `/players/2` (ВРТ, gold), `/players/65` (bronze), ширина карточки на мобильном в пределах экрана.

### 5.3. Кроссплатформенность (десктоп + мобильный)
- **Аудит** (Playwright + Edge, скрипт-аудит удалён после проверки): 46 маршрутов на 1440×900, 36 на 390×844 (включая кабинет и админку под логинами), 15 на 360×740. Итог: 0 горизонтальных переполнений, 0 ошибок консоли/страницы.
- **Найденные и исправленные проблемы:** (1) на `/players/*` таблицы в карточках распирали grid-колонку на 226px → `.grid > * { min-width: 0 }` и `.card { min-width: 0 }`; (2) на `/account?tab=team` имя в `.roster-row` выходило за экран на 15px → `.roster-row__main { overflow: hidden }`, `.roster-row__name { display: block }`; (3) скрытие имени в чипе аккаунта на ≤560px (`.account-chip__name`), чтобы шапка влезала на 360px.
- **Тач-эргономика:** `@media (pointer: coarse)`: увеличены `.pill`, `.btn-sm`, `.like-btn`, `.tab`, пункты навигации кабинета/админки, `.footer-links a` (padding .32rem), `.mobile-menu__extra a`, `.breadcrumbs a`, `.link-arrow`, `.seg-btn`, `.account-chip` (min-height 40), `.burger` 44×44; поля ввода 16px (нет авто-зума iOS).
- **Модалки/оверлеи:** `max-height: calc(100dvh - 32px)` (с fallback `100vh`), `padding-bottom: max(16px, env(safe-area-inset-bottom))`; cookie-баннер учитывает `safe-area-inset-bottom`.
- **PWA/иконки:** `public/icon-192.png`, `icon-512.png` (any + maskable), `apple-touch-icon.png`; `manifest.ts` — `display: standalone`, `scope: '/'`, `theme_color/background_color: #0c0d0f`, shortcuts «Матчи», «Режимы», «Топы», «Личный кабинет»; в `layout.tsx` — `appleWebApp`, `viewportFit: 'cover'`, `formatDetection.telephone: false`.
- **OG-превью:** `public/og-image.png` (1200×630: тёмная сетка, `TIME WREST`, карточка Волкова 90 TOTW, чипы режимов) подключено в `openGraph.images` и `twitter.images`.
- **Проверено визуально:** главная, профиль игрока (desktop/mobile/360, 4 серии карточек), команда, топы, режимы, матч, новости, поддержка, зал славы, вход, регистрация, кабинет (обзор/команда/настройки), админка (обзор, матчи, редактор матча, новости, команды, игроки, пользователи, сотрудники, режимы, досье, спонсоры, сезоны, аудит), мобильное меню, cookie-баннер.

### 5.4. Главная страница
- Hero: eyebrow «Футбольная лига 6×6 · {сезон}», `TIME` белый + `WREST` оранжевый (Inter 800), короткий лид без запрещённых E2E строк (не содержит «6 на 6» и «Время борьбы»), 3 CTA, 4 `.hero-stat`. Справа `.hero-match` (панель с оранжевыми уголками, кнопка «К матчу»/«Смотреть матч» — primary, «Другие матчи» — outline).
- Секция **«Как попасть в игру»**: `ol.steps` из 3 `.step-card` (номер `[ 01 ]`, оранжевая квадратная иконка, заголовок, текст) + ссылка «Стать игроком».
- Секция **«Частые вопросы»**: `FaqAccordion` (5 вопросов, по умолчанию открыт первый; ответы про очки и рейтинговый матч строятся из `getRulesData().map`, т.е. учитывают изменения коэффициентов в «Досье»).
- Порядок секций: Hero → Матчи лиги → Лидеры сезона → Как попасть в игру → Частые вопросы → Наши спонсоры. E2E-ограничения соблюдены (`.news-card` на главной нет, `.hero-stat` = 4, в `.hero-match` нет «Все режимы», `.main-nav` без «Зал славы»/«Правила», картинки с alt, один `h1`).

## 6. Архитектура и ключевые файлы (актуально)

- Стек: Next.js 16.5.3 (App Router) + React 19.3 + TypeScript 5.9 + SQLite через встроенный `node:sqlite`; шрифты `@fontsource/inter`, `@fontsource/oswald`; Zod 4, bcryptjs, lucide-react; dev: vitest 5, playwright-core 1.66, tsx.
- `src/lib/schema.ts` — 33 таблицы; `src/lib/db.ts` — `get/all/run/withTx` (вложенные транзакции через SAVEPOINT), `dropAllTables`, `closeDb`; `DB_PATH`/`DATA_DIR` читаются при каждом обращении.
- `scoring.ts` (очки, `DEFAULT_RULES` по ТЗ 5.1), `ratings.ts` (`recalculateSeason`), `matches.ts` (`saveMatch`, `deleteMatch`, `rollbackMatch`, ревизии), `teams.ts`, `modes.ts`, `tournaments.ts`, `season.ts`, `payments.ts`, `sponsors.ts`, `users.ts`, `auth.ts`, `permissions.ts`, `captcha.ts`, `rate-limit.ts`, `uploads.ts`, `mailer.ts`, `vk.ts` (уведомления о донатах/заявках в ВК), `audit.ts`, `settings.ts`/`settings-defs.ts`, `schemas.ts`, `api.ts` (`route()` — CSRF Origin-check + ошибки), `errors.ts`, `data.ts`, `format.ts`, `account-types.ts`, `player-card.ts`, `seed.ts`.
- **Роли:** остался **один уровень сотрудника** — `admin` с полным набором прав (`ALL_PERMISSIONS`); ключи `superadmin`/`moderator` в `LEVEL_PERMISSIONS` — только для совместимости со старыми записями. Обычные роли: `guest`, `player`. Топы рейтинга считаются автоматически, вручную не редактируются.
- API: `src/app/api/**` (~35 route-хендлеров), соглашение Next 16: `params: Promise<{id:string}>`, обёртка `route<{id:string}>(...)`, не экспортировать лишнее из `route.ts`.
- Скрипты: `scripts/seed.ts` (вызывает `src/lib/seed.ts`), `seed-assets.ts`, `ensure-db.ts`, `admin-code.ts`, `backup.ts`, `season-rollover.ts`.
- CI/деплой: `.github/workflows/ci.yml` (typecheck → unit → seed+build → E2E → deploy hook по `RENDER_DEPLOY_HOOK_URL`), `render.yaml`, `Dockerfile`, `docker-compose.yml`.

## 7. База данных и хранение данных (пользователь об этом спрашивал)

- **SQLite** — не отдельный сервер, а формат файла + встроенный модуль Node `node:sqlite`; ничего скачивать/устанавливать для БД не нужно. Из npm ставятся только библиотеки приложения (`node_modules`).
- Файл БД: `<root>\data\timewrest.db` (~0.5 МБ; рядом `-wal`/`-shm`, WAL, внешние ключи). Путь меняется `DATA_DIR` (по умолчанию `./data`).
- Где что: `data/timewrest.db` (БД), `data/uploads/` (загрузки пользователей, раздаются `/uploads/...`), `public/media/` (SVG-графика), `data/seed-credentials.txt`, `backups/` (копии), экспорт данных — `/api/account/export` (JSON).
- Как сохраняется: API → подготовленные SQL-запросы в транзакциях (`withTx`: BEGIN IMMEDIATE/COMMIT/ROLLBACK, вложенные — SAVEPOINT). Пример: сохранение матча = матч + составы + события + ревизия + аудит + пересчёт рейтинга одной транзакцией. Страницы — серверные компоненты, читают БД при каждом запросе; после перезапуска всё сохраняется.
- В интернет данные не уходят (кроме ВК-уведомлений о донатах/заявках, если настроен токен ВК; см. README). При деплое БД будет на сервере хостинга в `DATA_DIR` (нужен постоянный диск).
- Бэкап: `npm.cmd run backup` → `backups/timewrest-<дата>.db` (`VACUUM INTO`, ротация 14 файлов) + копировать `data/uploads/`. Сброс: `npm.cmd run seed` (данные удаляются, коды меняются).
- Переход на PostgreSQL возможен через переписывание `src/lib/db.ts` и SQL-запросов (см. README).

## 8. Решения по открытым вопросам ТЗ и ограничения (без изменений)

- Валюта — ₽ (`settings.currency/currency_symbol`), платежи — демо-провайдер + Stripe (Checkout + webhook), письма — журнал `emails` + Resend, ВК-уведомления — по желанию. Позиции GK/DEF/MID/FWD. Язык — только русский. Возраст 6+, для <18 согласие родителей. TOTP-2FA нет (вход сотрудника: одноразовый код + пароль). Rate limit в памяти процесса. Мониторинг ошибок не подключён. Удаление аккаунта обезличивает историю. `middleware` не используется.
- **Публичный URL не сделан**: нет доступа к аккаунтам GitHub/Render/VPS. Бесплатные туннели (cloudflared, localhost.run, serveo, pinggy, bore, tunnelmole) из этой среды не работают надёжно — не тратить время на повторные попытки. Инструкция деплоя — README «Деплой и автодеплой»: Render Blueprint (`render.yaml`, для постоянного диска нужен план Starter) или VPS/Docker; задать `APP_URL`, `AUTH_SECRET`, `CRON_SECRET`, при желании `RENDER_DEPLOY_HOOK_URL`.

## 9. Что осталось / следующие шаги

1. **Публикация в интернете** — главный незакрытый пункт (нужны аккаунты пользователя): GitHub → Render Blueprint / VPS; проверить HTTPS, `/api/health`, вход сотрудника по новому коду, cron backup/season. Можно провести пользователя пошагово.
2. Опционально: реальные Stripe/Resend/ВК-ключи, Redis для rate limit, Sentry, PostgreSQL/S3, английский/латышский, TOTP-2FA, редактируемые тексты FAQ/шагов в админке (сейчас FAQ на главной строится из кода + коэффициентов «Досье», шаги — константы в `src/app/page.tsx`).
3. Идеи для дальнейшего развития карточки: показывать мини-карточку/OVR в составе команды и топах, страница «коллекции карточек», шаринг карточки в соцсети (OG-картинка на игрока).
4. После любых изменений: `npm.cmd run typecheck && npm.cmd test && npm.cmd run build`; при необходимости `npm.cmd run test:e2e`, затем `npm.cmd run seed`; скриншоты в `docs/screenshots` обновлять при заметных UI-правках.

## 10. Грабли и правила работы в этой среде

- PowerShell: node/npm могут отсутствовать в PATH → `$env:PATH = "C:\Program Files\nodejs;$env:PATH"`, вызывать `npm.cmd`. Git: `C:\Program Files\Git\cmd\git.exe`.
- Не создавать файлы через `Set-Content -Encoding UTF8` в PowerShell 5.1 (BOM ломает JSON/TS) — использовать инструмент записи файлов. Для временных скриптов использовать папку проекта (например `.tmp-scripts/`, затем удалять) или `C:\Users\user\AppData\Local\Temp\opencode` (создавать при необходимости; ESM-скрипты с `playwright-core` должны лежать внутри проекта, чтобы резолвился пакет).
- Клиентские компоненты не должны импортировать серверные модули (`node:sqlite`); клиент-безопасные константы — в `format.ts`, `settings-defs.ts`, `scoring.ts`, `account-types.ts`, `player-card.ts`. Из серверных компонентов в клиентские — только plain-объекты (объекты `node:sqlite` имеют null-прототип).
- E2E-тест главной **запрещает** строки «Время борьбы» и «6 на 6» в тексте главной (поэтому слоган в логотипе — «лига 6×6», а лид hero не содержит этих фраз). E2E также проверяет: `.hero-stat` = 4, `.hero-match a` «Другие матчи» есть, «Все режимы» нет, `.news-card` на главной нет, `.step-card` = 3, `.faq-item` ≥ 4, карточки TOTW/ВРТ/bronze, мобильный overflow ≤ 2px на многих страницах, отсутствие изображений без `alt`.
- E2E использует селекторы `.roster-row`, `.stat-box`, `.mode-tile__name`, `.pill`, `.modal__close`, `#reg-name`, `#login-identifier` и др. — не переименовывать без правки теста. В E2E-шаге «Сотрудники: единый уровень администратора» проверяется создание второго админа и полный доступ.
- `next dev` может править `AGENTS.md`/`tsconfig.json` — нормально. `output: 'standalone'` не включать (несовместим с `next start`).
- В браузере headless использовать Edge: `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` (playwright-core). Для скриншотов удобно задавать cookie `tv_consent`, чтобы скрыть cookie-баннер.
- Старые коды сотрудников после reseed/`admin:code` недействительны — читать `data/seed-credentials.txt` / `data/admin-codes.log`.
- После правок `globals.css` проверять, что не появилось горизонтального скролла на 360px (особенно таблицы внутри `.card` и grid-элементы без `min-width: 0`).

## 11. Текущее состояние на момент передачи (31.12.2026)

- Сервер: `next start` слушает порт 3000 (запущен с `COOKIE_SECURE=false`), `GET /` → 200, `/api/health` → ok, сезон «Сезон 2 · Зима 2026/27».
- БД: чистая демо-база после финального `npm run seed` (плюс 3 демо-заявки в лигу: 1 новая, 1 в работе, 1 принята).
- Действующие коды: `admin` → `TW-VUB3-GLL2`, `admin2` → `TW-XY3N-KJ5W`.
- Дизайн: «Индустриальный графит» (референс №2), карточки игроков 4 серий, PWA-иконки, OG-превью, обновлённые скриншоты в `docs/screenshots/` (21 шт., включая `join.png` и `admin-applications.png`).
- Тесты: 62 unit + 37 E2E, typecheck и build — зелёные.
- Временная папка `.tmp-scripts/` удалена перед коммитом; артефакты аудита лежат в `C:\Users\user\AppData\Local\Temp\opencode` (вне проекта).
- Git: все изменения закоммичены (см. `git log`; последние коммиты — этап 2 и «заявки в лигу + настройки контактов»), рабочее дерево чистое. Remote не настроен.

## 12. Обновление 31.12.2026: заявки на вступление в лигу и подготовка к релизу

- **Публичная форма `/join`** («Вступить в лигу», `src/app/join/page.tsx` + `src/components/LeagueJoinForm.tsx`): имя*, контакт* (телефон/VK/Telegram), email, цель (`player` — хочу играть / `team` — хочу заявить команду / `other` — другой вопрос), позиция, сообщение, капча (`/api/captcha`), обязательное согласие на обработку ПД, honeypot-поле. API `POST /api/league-applications` (rate limit 8/час на IP, zod, капча) сохраняет заявку в таблицу **`league_applications`** (id, name, contact, email, goal, position, message, source, consent_at, status `new|in_progress|accepted|rejected`, admin_note, processed_by/at, created_at) и вызывает `notifyVkNewLeagueApplication`.
- **Админка `/admin/applications`** («Заявки в лигу», `src/app/admin/applications/page.tsx` + `src/components/admin/LeagueApplicationsAdmin.tsx`): фильтры по статусу со счётчиками, карточки заявок с кликабельными контактами, заметкой администратора, кнопками «В работу / Принять / Отклонить / В новые / Сохранить заметку / Удалить» (удаление с confirm). API `PATCH/DELETE /api/admin/league-applications/[id]` (право `applications.manage`; добавлено в `Permission`/`ALL_PERMISSIONS`; иконка `Inbox` в `AdminShell`). Аудит: `league_application.status`, `league_application.note`, `league_application.delete`. В обзоре админки — KPI «Новых заявок в лигу» и быстрая кнопка. В сиде — 3 демо-заявки.
- **VK-получатель настраивается админом**: настройка `vk_notify_target` («Досье и правила» → «Настройки лиги» → «VK для уведомлений (ID или ссылка)»). `src/lib/league-applications-shared.ts::parseVkTarget` понимает число, `idN`, `vk.com/idN`, `m.vk.com/...`, короткое имя (резолв через `utils.resolveScreenName`, кэш 10 мин, только личная страница) и `@username`; если пусто → `VK_NOTIFY_PEER_ID` → `104427143`. `src/lib/vk.ts` переписан: `vkNotifyTargetRaw()`, `resolvePeerId()`, логирование, `notifyVkNewLeagueApplication()`; уведомления отправляются о заявках в лигу, донатах и спонсорских анкетах. **Пока `VK_TOKEN` не задан, реальные сообщения в ВК не уходят — всё пишется в `data/vk-notifications.log`** (в админке выводится предупреждение).
- **Контакты и расписание — в настройках** (`src/lib/settings-defs.ts`): добавлены `league_phone_hours`, `league_game_days`, `league_game_days_note`, `league_vk`, `league_telegram`, `vk_notify_target`. `/contacts` берёт их из БД, показывает карточки VK/Telegram (если заполнены), кнопку «Оставить заявку на вступление», вопрос «Как вступить в лигу?». `/join` показывает «Что будет дальше» и контакты.
- **Ссылки на `/join`**: главная (блок «Как попасть в игру»: primary «Оставить заявку» + «Регистрация игрока»), футер («Заявка на вступление»), `/contacts`, `sitemap.ts` (добавлены `/join` и `/matches`).
- **Тесты**: `tests/unit/league-applications.test.ts` (12 тестов: parseVkTarget, vkProfileUrl, contactHref, БД-цикл заявок) → всего 62 unit; новый E2E-шаг «Заявка на вступление в лигу: форма /join → ВК-лог → админка, статус, заметка, удаление» (+ `/join` в мобильном списке) → 37 E2E. Визуально проверены `/join` (десктоп/мобильный), `/contacts`, `/admin/applications` (десктоп/мобильный): без переполнений и ошибок консоли.
- **Документы**: `docs/RELEASE_CHECKLIST.md` — список данных, которые нужно получить от пользователя для релиза; README и `.env.example` обновлены; скриншоты `docs/screenshots/join.png`, `admin-applications.png`.
- **Ожидает пользователя (см. `docs/RELEASE_CHECKLIST.md`)**: публичные контакты (email, телефон и часы, адрес арены, игровые дни, ссылки ВК/Telegram), VK ID/ссылка для уведомлений + `VK_TOKEN` сообщества (+ при желании `VK_GROUP_ID`), юридические реквизиты для документов (оператор, ИНН/ОГРН, юр. адрес, email по ПД, юрисдикция, дата редакции), домен и хостинг, реальные интеграции (платежи/письма), судьба демо-контента. После получения данных — вписать значения в настройки/документы и задеплоить.
- **Ответ на вопрос «куда сейчас приходят заявки»**: до этого обновления — никуда централизованно: регистрация создаёт аккаунт (виден в `/admin/users`), заявки в команду приходят только капитану в личный кабинет, уведомления в ВК были лишь по донатам и спонсорским анкетам. Теперь заявка с `/join` приходит в ВК на указанный админом контакт и в `/admin/applications`.
