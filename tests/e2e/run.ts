/**
 * E2E-тесты основных сценариев «TIME WREST» (Playwright + установленный Edge/Chrome).
 * Требуют запущенный сервер с демо-данными: npm run dev (или npm run start) + npm run seed.
 * Запуск: npm run test:e2e
 * Внимание: тесты создают и удаляют тестовые сущности; для чистой демо-базы после прогона выполните npm run seed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';

const BASE = (process.env.E2E_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const EDGE = process.env.E2E_BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const TS = Date.now().toString().slice(-6);
fs.mkdirSync(path.join(process.cwd(), 'tests', 'e2e', 'screenshots'), { recursive: true });

const results: Array<{ name: string; ok: boolean; error?: string }> = [];
let stepErrors: string[] = [];

function check(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}
async function step(name: string, fn: () => Promise<void>): Promise<void> {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name} (${Date.now() - started} мс)`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, ok: false, error: msg });
    console.log(`  ✗ ${name}\n      ${msg.split('\n').slice(0, 6).join('\n      ')}`);
    if (stepErrors.length) console.log(`      console: ${stepErrors.slice(0, 3).join(' | ')}`);
  } finally {
    stepErrors = [];
  }
}

/** Исходный текст страницы (без CSS-трансформаций регистра). */
async function bodyText(page: Page): Promise<string> {
  return (await page.locator('body').textContent()) ?? '';
}

/** Переход + ожидание сети + небольшая пауза для гидратации React. */
async function open(page: Page, url: string, wait: 'networkidle' | 'domcontentloaded' = 'networkidle'): Promise<number> {
  const resp = await page.goto(url.startsWith('http') ? url : `${BASE}${url}`, { waitUntil: wait });
  if (wait === 'networkidle') await page.waitForTimeout(250);
  else await page.waitForTimeout(150);
  return resp?.status() ?? 0;
}

async function newContext(browser: Browser, opts: { mobile?: boolean } = {}): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({
    viewport: opts.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: !!opts.mobile, hasTouch: !!opts.mobile, locale: 'ru-RU',
  });
  await ctx.addCookies([{
    name: 'tv_consent',
    value: encodeURIComponent(JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: new Date().toISOString() })),
    domain: new URL(BASE).hostname, path: '/',
  }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', (m) => { if (m.type() === 'error') stepErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => stepErrors.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on('dialog', (d) => { void d.accept(); });
  return { ctx, page };
}

async function login(page: Page, email: string, password: string): Promise<void> {
  await open(page, '/login', 'domcontentloaded');
  await page.locator('button.card').filter({ hasText: 'Игрок' }).first().click();
  await page.fill('#login-identifier', email);
  await page.fill('#login-password', password);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('**/account**', { timeout: 30000 });
}

async function openModeModal(page: Page, name: 'Игра' | 'Рейтинговый' | 'Турнир'): Promise<void> {
  await page.locator('.mode-tile__name').filter({ hasText: new RegExp(`^${name}$`) }).click();
  await page.waitForSelector('.modal', { timeout: 10000 });
}

async function logout(page: Page): Promise<void> {
  await page.evaluate(async () => { await fetch('/api/auth/logout', { method: 'POST' }); });
}

async function registerPlayer(page: Page, name: string, email: string, password: string): Promise<void> {
  await open(page, '/register?role=player', 'domcontentloaded');
  await page.waitForFunction(() => /Сколько будет/.test(document.body.textContent ?? ''), undefined, { timeout: 15000 });
  await page.waitForTimeout(200);
  const text = (await page.locator('form').textContent()) ?? '';
  const m = /Сколько будет (\d+) ([+−×-]) (\d+)\?/.exec(text);
  check(m, 'Не найден вопрос CAPTCHA');
  const a = Number(m![1]); const b = Number(m![3]);
  const ans = m![2] === '+' ? a + b : m![2] === '−' || m![2] === '-' ? a - b : a * b;
  await page.fill('#reg-name', name);
  await page.fill('#reg-email', email);
  await page.fill('#reg-pass', password);
  await page.fill('#reg-pass2', password);
  await page.locator('input[placeholder="Ответ"]').fill(String(ans));
  const checks = page.locator('input[type=checkbox]');
  await checks.nth(0).check();
  await checks.nth(1).check();
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('**/account**', { timeout: 30000 });
}

async function selectByText(page: Page, selector: string, text: string): Promise<void> {
  const value = await page.locator(selector).evaluate((el, t) => {
    const sel = el as HTMLSelectElement;
    const opt = Array.from(sel.options).find((o) => o.textContent?.includes(t));
    return opt ? opt.value : '';
  }, text);
  check(value !== '', `В списке ${selector} нет опции «${text}»`);
  await page.locator(selector).selectOption(value);
}

async function teamPoints(page: Page, teamId: number): Promise<number> {
  await open(page, `/teams/${teamId}`, 'domcontentloaded');
  const text = await page.locator('.stat-box').first().locator('b').textContent();
  return Number((text ?? '').replace(/[^\d-]/g, ''));
}

/** Ждём, пока в документе появится/исчезнет текст (по textContent, без учёта CSS-регистра). */
async function waitText(page: Page, text: string, present = true, timeout = 15000): Promise<void> {
  await page.waitForFunction(([t, p]) => ((document.body.textContent ?? '').includes(t as string)) === p, [text, present] as [string, boolean], { timeout });
}

function freshAdminCode(loginName = 'admin'): string {
  execSync(`npm run admin:code -- ${loginName}`, { stdio: 'ignore', cwd: process.cwd() });
  const lines = fs.readFileSync(path.join(process.cwd(), 'data', 'admin-codes.log'), 'utf8').trim().split(/\r?\n/);
  const last = lines[lines.length - 1].split('\t');
  check(last[2]?.startsWith('TW-'), 'Не удалось получить свежий код администратора (data/admin-codes.log)');
  return last[2].trim();
}

async function staffLogin(page: Page, code: string, loginName: string, password: string): Promise<void> {
  await open(page, '/login?role=staff', 'domcontentloaded');
  await page.fill('#staff-code', code);
  await page.locator('form button[type=submit]').click();
  await page.waitForSelector('#staff-login', { timeout: 15000 });
  await page.fill('#staff-login', loginName);
  await page.fill('#staff-password', password);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('**/admin**', { timeout: 30000 });
}

async function main() {
  console.log(`\nE2E «TIME WREST» → ${BASE}  (запуск ${TS})\n`);
  try {
    const r = await fetch(BASE);
    if (!r.ok) throw new Error(String(r.status));
  } catch (e) {
    console.error(`Сервер ${BASE} недоступен. Запустите npm run dev и npm run seed. (${e})`);
    process.exit(1);
  }
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });

  // ── 1. Публичные страницы ────────────────────────────────────────────────
  console.log('Публичные страницы, SEO и доступность');
  {
    const { ctx, page } = await newContext(browser);
    await step('Главная: TIME WREST, ближайший матч, кнопки разделов, meta и JSON-LD, alt у изображений', async () => {
      await open(page, '/');
      const homeText = await bodyText(page);
      const homeVisible = await page.locator('main').innerText();
      check((await page.title()).includes('TIME WREST'), 'title не содержит название лиги');
      check(homeVisible.includes('TIME WREST'), 'название лиги не найдено на главной');
      check(!homeVisible.includes('Время борьбы') && !homeText.includes('Время борьбы'), 'на главной остался слоган «Время борьбы»');
      check(!homeVisible.includes('6 на 6'), 'на главной осталось описание формата 6 на 6');
      check((await page.locator('.hero-match').count()) === 1, 'на главной нет карточки ближайшего матча');
      check((await page.locator('.hero-match a').filter({ hasText: 'Другие матчи' }).count()) === 1, 'нет кнопки «Другие матчи»');
      check((await page.locator('.hero-match a').filter({ hasText: 'Все режимы' }).count()) === 0, 'кнопка «Все режимы» должна быть убрана');
      check((await page.locator('.hero-stat').count()) === 4, 'на главной нет блока «Лига в цифрах»');
      const homeUpper = homeVisible.toUpperCase();
      check(homeUpper.includes('МАТЧИ ЛИГИ'), 'на главной нет блока матчей');
      check(homeUpper.includes('ЛИДЕРЫ СЕЗОНА'), 'на главной нет блока лидеров сезона');
      check((await page.locator('.news-card').count()) === 0, 'на главной не должно быть ленты новостей');
      check((await page.locator('.sponsor-tile').count()) >= 2, 'на главной нет блока «Наши спонсоры»');
      const navText = (await page.locator('.main-nav').textContent()) ?? '';
      check(!navText.includes('Зал славы') && !navText.includes('Правила'), 'в основном меню остались лишние разделы');
      check((await page.locator('.header-rules').count()) === 1, 'нет ссылки «Правила» в шапке');
      check((await page.locator('meta[name="description"]').count()) === 1, 'нет meta description');
      check((await page.locator('script[type="application/ld+json"]').count()) >= 1, 'нет JSON-LD');
      const noAlt = await page.evaluate(() => Array.from(document.images).filter((i) => !i.hasAttribute('alt')).length);
      check(noAlt === 0, `изображений без alt: ${noAlt}`);
      check((await page.locator('h1').count()) === 1, 'на странице должен быть один h1');
      check((await page.locator('.step-card').count()) === 3, 'на главной нет блока «Как попасть в игру» из 3 шагов');
      check((await page.locator('.faq-item').count()) >= 4, 'на главной нет блока «Частые вопросы»');
      await page.locator('.faq-item__q').nth(1).click();
      check((await page.locator('.faq-item__panel:not([hidden])').count()) === 1, 'в FAQ должен раскрываться ровно один вопрос');
      await open(page, '/matches');
      check((await page.locator('.match-row').count()) >= 5, 'на странице матчей меньше 5 записей');
    });
    await step('Новости: лента, фильтр категории, страница новости', async () => {
      await open(page, '/news');
      check((await page.locator('.news-card').count()) >= 5, 'в ленте меньше 5 новостей');
      await page.locator('.pill').filter({ hasText: 'Анонс' }).click();
      await page.waitForURL('**/news?category=announcement**');
      await page.waitForTimeout(300);
      check((await page.locator('.news-card').count()) >= 1, 'нет новостей в категории «Анонс»');
      await page.locator('.news-card__title a').first().click();
      await page.waitForURL('**/news/**');
      await page.waitForSelector('.article-body p');
      check((await page.locator('.article-body p').count()) >= 2, 'у новости нет текста');
    });
    await step('Топы: подиум, вкладки, архив сезона, поиск; архив сезонов', async () => {
      await open(page, '/top');
      check((await page.locator('.data-table tbody tr').count()) >= 10, 'в топе игроков меньше 10 строк');
      check((await page.locator('.podium-card').count()) === 3, 'нет подиума топ-3');
      await open(page, '/top?tab=teams');
      check((await bodyText(page)).includes('Титан'), 'в топе команд нет «Титана»');
      await open(page, '/top?season=season-1');
      check((await bodyText(page)).includes('архив сезона'), 'нет предупреждения об архиве');
      await open(page, `/top?q=${encodeURIComponent('Волков')}`);
      check((await page.locator('.data-table tbody tr').count()) === 1, 'поиск по фамилии не вернул одну строку');
      await open(page, '/hall-of-fame');
      check((await bodyText(page)).includes('Чемпион сезона'), 'в архиве сезонов нет чемпиона');
      await open(page, '/rules');
      check((await page.locator('a[href="/hall-of-fame"]').filter({ hasText: 'Архив сезонов' }).count()) >= 1, 'на странице правил нет кнопки «Архив сезонов»');
    });
    await step('Режимы: только 3 плитки; в окне — описание и «Бросить вызов» / «Подать заявку»', async () => {
      await open(page, '/modes');
      check((await page.locator('.mode-tile').count()) === 3, 'должно быть 3 режима');
      const visibleText = await page.locator('main').innerText();
      check(!visibleText.includes('Кубок января') && !visibleText.includes('Кубок декабря'), 'на странице режимов не должно быть турниров и расписаний');
      await openModeModal(page, 'Турнир');
      const tour = (await page.locator('.modal').textContent()) ?? '';
      check(tour.includes('Кубок января'), 'в окне турнира нет открытого турнира');
      check(tour.includes('Подать заявку'), 'в окне турнира нет кнопки «Подать заявку»');
      await page.locator('.modal__close').click();
      await openModeModal(page, 'Игра');
      check((((await page.locator('.modal').textContent()) ?? '')).includes('Бросить вызов'), 'в окне режима нет кнопки «Бросить вызов»');
      await page.locator('.modal__close').click();
    });
    await step('Профили команды, игрока и матча', async () => {
      await open(page, '/teams/1');
      check((await page.locator('h1').textContent() ?? '').includes('Шторм'), 'нет названия команды');
      check((await page.locator('.roster-row').count()) >= 8, 'в составе меньше 8 игроков');
      check((await page.getByRole('button', { name: 'Редактировать команду' }).count()) === 0, 'редактирование команды видно не администратору');
      await open(page, '/players/1');
      check((await page.locator('h1').textContent() ?? '').includes('Максим Волков'), 'нет имени игрока');
      check((await page.getByRole('button', { name: 'Редактировать игрока' }).count()) === 0, 'редактирование игрока видно не администратору');
      const playerCard = page.locator('.pl-card');
      check((await playerCard.count()) === 1, 'в профиле игрока нет карточки игрока');
      const cardText = (await playerCard.textContent()) ?? '';
      check(cardText.includes('TOTW') && cardText.includes('OVR'), 'карточка лидера сезона должна быть серии TOTW с OVR');
      check(cardText.includes('Голы') && cardText.includes('Ассисты') && cardText.includes('Очки'), 'в карточке нет голов, ассистов и очков');
      check((await page.locator('.player-showcase__kpi').count()) === 4, 'в шапке профиля нет 4 ключевых показателей');
      await open(page, '/players/2');
      const gkCard = page.locator('.pl-card');
      check((((await gkCard.textContent()) ?? '')).includes('ВРТ'), 'карточка вратаря должна показывать позицию ВРТ');
      check((await gkCard.getAttribute('data-tier')) === 'gold', 'вратарь с сухими матчами должен получать золотую серию');
      await open(page, '/players/65');
      check((await page.locator('.pl-card').getAttribute('data-tier')) === 'bronze', 'игрок без матчей должен получать бронзовую серию');
      await open(page, '/matches/16');
      check((await bodyText(page)).includes('MVP матча'), 'на странице матча нет MVP');
    });
    await step('Служебные страницы и 404', async () => {
      for (const p of ['/rules', '/contacts', '/privacy', '/terms', '/consent', '/support', '/join']) {
        const status = await open(page, p, 'domcontentloaded');
        check(status === 200, `${p} вернул ${status}`);
      }
      const status = await open(page, `/no-such-page-${TS}`, 'domcontentloaded');
      check(status === 404, 'несуществующая страница должна вернуть 404');
      check((await bodyText(page)).includes('Страница не найдена'), 'нет текста 404');
    });
    await step('Cookie-баннер: появляется без согласия, настройки категорий сохраняются', async () => {
      const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const p = await fresh.newPage();
      await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.cookie-banner', { timeout: 8000 });
      await p.getByRole('button', { name: 'Настроить' }).click();
      await p.waitForSelector('text=Настройки cookie');
      await p.getByRole('button', { name: 'Принять все' }).click();
      await p.waitForTimeout(1300);
      check((await p.locator('.cookie-banner').count()) === 0, 'баннер не скрылся после принятия');
      await fresh.close();
    });
    await step('Мобильная вёрстка: бургер-меню и отсутствие горизонтального скролла', async () => {
      const { ctx: mctx, page: mp } = await newContext(browser, { mobile: true });
      for (const p of ['/', '/news', '/modes', '/top', '/support', '/join', '/players/1', '/players/2', '/players/64', '/teams/1', '/matches/16', '/rules']) {
        await open(mp, p);
        const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(overflow <= 2, `горизонтальный скролл на ${p}: +${overflow}px`);
      }
      // карточка игрока на мобильном не должна вылезать за экран
      await open(mp, '/players/1');
      const cardBox = await mp.locator('.pl-card').boundingBox();
      check(!!cardBox && cardBox.x >= 0 && cardBox.x + cardBox.width <= 390, 'карточка игрока выходит за пределы мобильного экрана');
      await open(mp, '/');
      const faqCount = await mp.locator('.faq-item__q').count();
      check(faqCount >= 4, 'на главной нет FAQ для проверки аккордеона');
      await mp.locator('.faq-item__q').nth(1).click();
      check((await mp.locator('.faq-item__q').nth(1).getAttribute('aria-expanded')) === 'true', 'аккордеон FAQ не раскрывается на мобильном');
      await open(mp, '/news', 'domcontentloaded');
      await mp.locator('.burger').click();
      await mp.waitForSelector('.mobile-menu');
      await mp.locator('.mobile-menu__link').filter({ hasText: 'Новости' }).click();
      await mp.waitForURL('**/news');
      await mctx.close();
    });
    await ctx.close();
  }

  // ── 2. Роли, вход, лайки, регистрация ───────────────────────────────────
  console.log('\nРоли, вход, лайки и регистрация');
  {
    const { ctx, page } = await newContext(browser);
    await step('Сотрудник не может войти через обычную форму (нужен одноразовый код)', async () => {
      await open(page, '/login', 'domcontentloaded');
      await page.locator('button.card').filter({ hasText: 'Игрок' }).first().click();
      await page.fill('#login-identifier', 'admin');
      await page.fill('#login-password', 'Admin123!');
      await page.locator('form button[type=submit]').click();
      await page.waitForSelector('.alert--error');
      check((await page.locator('.alert--error').textContent() ?? '').includes('Работник'), 'нет подсказки про вход сотрудника');
    });
    await step('Гость входит, ставит и снимает лайки под новостью и в профиле футболиста', async () => {
      await login(page, 'guest@timewrest.ru', 'Guest123!');
      check((await bodyText(page)).includes('Гость'), 'в кабинете нет роли «Гость»');
      await open(page, '/news');
      const like = page.locator('.like-btn').first();
      const before = Number(((await like.textContent()) ?? '').replace(/[^\d]/g, ''));
      await like.click();
      await page.waitForFunction((n) => {
        const el = document.querySelector('.like-btn');
        return !!el && Number((el.textContent ?? '').replace(/[^\d]/g, '')) === n && el.getAttribute('aria-pressed') === 'true';
      }, before + 1, { timeout: 10000 });
      await like.click();
      await page.waitForFunction((n) => {
        const el = document.querySelector('.like-btn');
        return !!el && Number((el.textContent ?? '').replace(/[^\d]/g, '')) === n && el.getAttribute('aria-pressed') === 'false';
      }, before, { timeout: 10000 });

      // Лайк на профиле футболиста
      await open(page, '/players/1');
      const plike = page.locator('.like-btn').first();
      const pbefore = Number(((await plike.textContent()) ?? '').replace(/[^\d]/g, ''));
      await plike.click();
      await page.waitForFunction((n) => {
        const el = document.querySelector('.like-btn');
        return !!el && Number((el.textContent ?? '').replace(/[^\d]/g, '')) === n && el.getAttribute('aria-pressed') === 'true';
      }, pbefore + 1, { timeout: 10000 });
      await plike.click();
      await page.waitForFunction((n) => {
        const el = document.querySelector('.like-btn');
        return !!el && Number((el.textContent ?? '').replace(/[^\d]/g, '')) === n && el.getAttribute('aria-pressed') === 'false';
      }, pbefore, { timeout: 10000 });
    });
    await step('Гость не попадает в админ-панель', async () => {
      await open(page, '/admin', 'domcontentloaded');
      check(!page.url().includes('/admin'), 'гость получил доступ к /admin');
    });
    await step('Аноним при клике на лайк перенаправляется на вход', async () => {
      const { ctx: actx, page: ap } = await newContext(browser);
      await open(ap, '/news');
      await ap.locator('.like-btn').first().click();
      await ap.waitForURL('**/login?next=**', { timeout: 10000 });
      await actx.close();
    });
    await step('Регистрация нового игрока с CAPTCHA и согласиями', async () => {
      await logout(page);
      await registerPlayer(page, `Тест Игрок ${TS}`, `e2e.player.${TS}@test.local`, 'Testpass1!');
      await page.waitForTimeout(400);
      check((await bodyText(page)).includes('Тест Игрок'), 'после регистрации нет имени в кабинете');
      check(page.url().includes('tab=team'), 'после регистрации игрока не открылась вкладка «Команда»');
    });
    await step('Восстановление пароля: письмо и демо-ссылка', async () => {
      await open(page, '/forgot-password', 'domcontentloaded');
      await page.fill('#forgot-email', `e2e.player.${TS}@test.local`);
      await page.locator('form button[type=submit]').click();
      await page.waitForSelector('.alert--success', { timeout: 10000 });
      check((await page.locator('.alert--success').textContent() ?? '').includes('письмо'), 'нет сообщения об отправке письма');
    });
    await ctx.close();
  }

  // ── 3. Команды, заявки, приглашения, запись в режимы ───────────────────
  console.log('\nКоманды, заявки и запись в режимы');
  {
    const { ctx: capCtx, page: cap } = await newContext(browser);
    const { ctx: plCtx, page: pl } = await newContext(browser);
    const { ctx: freeCtx, page: freeP } = await newContext(browser);
    let newTeamId = 0;
    await step('Игрок создаёт команду и становится капитаном', async () => {
      await login(cap, `e2e.player.${TS}@test.local`, 'Testpass1!');
      await open(cap, '/account?tab=team');
      await cap.fill('#team-name', `Тест ${TS}`);
      await cap.fill('#team-city', 'Москва');
      await cap.locator('form button[type=submit]').filter({ hasText: 'Создать команду' }).click();
      await waitText(cap, 'Заявки на вступление', true);
      check((await bodyText(cap)).includes('Капитан'), 'нет бейджа капитана');
      const href = await cap.locator('a').filter({ hasText: 'Страница команды' }).first().getAttribute('href');
      newTeamId = Number((href ?? '').split('/').pop());
      check(newTeamId > 0, 'не удалось определить id команды');
    });
    await step('Новый игрок подаёт заявку со страницы команды, капитан подтверждает', async () => {
      await registerPlayer(pl, `Тест Второй ${TS}`, `e2e.second.${TS}@test.local`, 'Testpass1!');
      await open(pl, `/teams/${newTeamId}`);
      await pl.fill('#join-msg', 'Готов играть, есть опыт 6×6');
      await pl.locator('button').filter({ hasText: 'Подать заявку' }).click();
      await waitText(pl, 'на рассмотрении', true);
      await open(cap, `/account?tab=team`);
      check((await bodyText(cap)).includes('Готов играть'), 'капитан не видит сообщение заявки');
      await cap.locator('button').filter({ hasText: 'Принять' }).first().click();
      await waitText(cap, 'Игрок добавлен в состав', true);
      await cap.waitForTimeout(900);
      await open(cap, `/account?tab=team`);
      check((await cap.locator('.roster-row').count()) === 2, `в составе после подтверждения не 2 игрока (${await cap.locator('.roster-row').count()})`);
    });
    await step('Капитан приглашает свободного агента, тот принимает приглашение', async () => {
      await cap.fill('#invite-q', 'Артём');
      await cap.locator('button').filter({ hasText: 'Найти' }).click();
      await cap.waitForSelector('button:has-text("Пригласить")', { timeout: 10000 });
      await cap.locator('button').filter({ hasText: 'Пригласить' }).first().click();
      await waitText(cap, 'Приглашение отправлено', true);
      await login(freeP, 'free@timewrest.ru', 'Player123!');
      await open(freeP, '/account?tab=team');
      await freeP.locator('button').filter({ hasText: 'Принять' }).first().click();
      await freeP.waitForFunction(() => {
        const t = document.body.textContent ?? '';
        return t.includes('Вы вступили') || t.includes('Состав команды');
      }, undefined, { timeout: 10000 });
      await freeP.waitForTimeout(900);
      await open(freeP, `/teams/${newTeamId}`);
      check((await freeP.locator('.roster-row').count()) === 3, `после приглашения в составе не 3 игрока (${await freeP.locator('.roster-row').count()})`);
    });
    await step('В составе меньше 6 игроков — «Бросить вызов» заблокирована с пояснением', async () => {
      await open(cap, '/modes');
      await openModeModal(cap, 'Игра');
      const gameModal = cap.locator('.modal');
      const btn = gameModal.locator('button').filter({ hasText: 'Бросить вызов' });
      check(await btn.isDisabled(), 'кнопка должна быть заблокирована при составе < 6');
      check(((await gameModal.textContent()) ?? '').includes('нужно минимум 6'), 'нет пояснения про минимум 6 игроков');
      await cap.locator('.modal__close').click();
    });
    await step('Капитан «Атланта» записывает и отменяет запись в «Рейтинговый»', async () => {
      const { ctx: rctx, page: rp } = await newContext(browser);
      await login(rp, 'p33@timewrest.ru', 'Player123!');
      await open(rp, '/modes');
      await openModeModal(rp, 'Рейтинговый');
      const ratingModal = rp.locator('.modal');
      const btn = ratingModal.locator('button').filter({ hasText: 'Записаться в режим' });
      check(await btn.isEnabled(), 'капитан «Атланта» должен иметь возможность записать команду в рейтинг');
      await btn.click();
      await rp.waitForFunction(() => Array.from(document.querySelectorAll('.modal button')).some((b) => (b.textContent ?? '').includes('Отменить запись')), undefined, { timeout: 10000 });
      await ratingModal.locator('button').filter({ hasText: 'Отменить запись' }).click();
      await rp.waitForFunction(() => {
        const m = document.querySelector('.modal');
        return !!m && Array.from(m.querySelectorAll('button')).some((b) => (b.textContent ?? '').includes('Записаться в режим') && !b.hasAttribute('disabled'));
      }, undefined, { timeout: 15000 });
      await rp.locator('.modal__close').click();
      await rctx.close();
    });
    await capCtx.close(); await plCtx.close(); await freeCtx.close();
  }

  // ── 3b. Вызовы команд и командная почта ─────────────────────────────────
  console.log('\nВызовы команд и командная почта');
  {
    const { ctx: stormCtx, page: stormCap } = await newContext(browser);
    const { ctx: titanCtx, page: titanCap } = await newContext(browser);
    const { ctx: titanMemberCtx, page: titanMember } = await newContext(browser);
    const callText = `E2E-вызов-${TS}`;
    const declineReason = `E2E-причина-${TS}`;
    const acceptNote = `E2E-согласны-${TS}`;

    await step('Капитан «Шторма» бросает вызов «Титану» в «Рейтинговом» — сообщение уходит в общую почту команды', async () => {
      await login(stormCap, 'player@timewrest.ru', 'Player123!');
      await open(stormCap, '/modes');
      await openModeModal(stormCap, 'Рейтинговый');
      const modal = stormCap.locator('.modal');
      const optVal = await modal.locator('#challenge-opponent-rating option').filter({ hasText: 'Титан' }).first().getAttribute('value');
      check(optVal, 'в списке соперников нет «Титана»');
      await modal.locator('#challenge-opponent-rating').selectOption(optVal!);
      await modal.locator('#challenge-message-rating').fill(callText);
      await modal.locator('[data-testid=challenge-submit]').click();
      const sentAlert = modal.locator('.alert--success').filter({ hasText: 'Вызов отправлен команде «Титан»' });
      await sentAlert.waitFor({ timeout: 10000 });
      check(((await sentAlert.textContent()) ?? '').includes('командной почте'), 'нет подтверждения отправки вызова');
      await stormCap.locator('.modal__close').click();
    });

    await step('Игрок «Титана» видит вызов в почте команды, но кнопки ответа доступны только капитану', async () => {
      await login(titanMember, 'p10@timewrest.ru', 'Player123!');
      await open(titanMember, '/account?tab=mail');
      await titanMember.waitForSelector('[data-testid=team-mail-item]', { timeout: 15000 });
      const item = titanMember.locator('[data-testid=team-mail-item]').filter({ hasText: callText }).first();
      check((await item.count()) === 1, 'вызов не появился в командной почте «Титана»');
      check(((await item.textContent()) ?? '').includes('Вызов на матч от «Шторм»'), 'в письме нет заголовка вызова');
      check((await item.locator('button').filter({ hasText: 'Принять вызов' }).count()) === 0, 'обычный игрок не должен видеть кнопки ответа');
      check(((await item.textContent()) ?? '').includes('только капитан'), 'нет пояснения, что отвечает капитан команды');
    });

    await step('Капитан «Титана»: отказ без причины невозможен, с причиной — ответ приходит в почту «Шторма»', async () => {
      await login(titanCap, 'p09@timewrest.ru', 'Player123!');
      await open(titanCap, '/account?tab=mail');
      await titanCap.waitForSelector('[data-testid=team-mail-item]', { timeout: 15000 });
      const item = titanCap.locator('[data-testid=team-mail-item]').filter({ hasText: callText }).first();
      check((await item.count()) === 1, 'капитан «Титана» не видит вызов');
      await item.locator('button').filter({ hasText: 'Отклонить вызов' }).click();
      await titanCap.waitForFunction((needle) => {
        const el = Array.from(document.querySelectorAll('[data-testid=team-mail-item]')).find((x) => (x.textContent ?? '').includes(needle as string));
        return !!el && (el.textContent ?? '').includes('причину');
      }, callText, { timeout: 10000 });
      await titanCap.waitForTimeout(500);
      check((await item.locator('button').filter({ hasText: 'Отклонить вызов' }).count()) === 1, 'без причины вызов не должен отклоняться');
      await item.locator('textarea').fill(declineReason);
      await item.locator('button').filter({ hasText: 'Отклонить вызов' }).click();
      await titanCap.waitForFunction((reason) => {
        const t = document.body.textContent ?? '';
        return t.includes(reason as string) && t.includes('Отклонён');
      }, declineReason, { timeout: 15000 });

      await open(stormCap, '/account?tab=mail');
      await stormCap.waitForSelector('[data-testid=team-mail-item]', { timeout: 15000 });
      const stormItem = stormCap.locator('[data-testid=team-mail-item]').filter({ hasText: declineReason }).first();
      check((await stormItem.count()) === 1, 'ответ об отказе не пришёл в командную почту «Шторма»');
      const txt = (await stormItem.textContent()) ?? '';
      check(txt.includes('Вызов отклонён') && txt.includes(declineReason), 'в письме нет статуса отказа или причины');
    });

    await step('Принятие вызова в «Игре»: капитан «Титана» принимает — подтверждение приходит в почту «Шторма»', async () => {
      await open(stormCap, '/modes');
      await openModeModal(stormCap, 'Игра');
      const modal = stormCap.locator('.modal');
      const optVal = await modal.locator('#challenge-opponent-game option').filter({ hasText: 'Титан' }).first().getAttribute('value');
      check(optVal, 'в списке соперников нет «Титана» (Игра)');
      await modal.locator('#challenge-opponent-game').selectOption(optVal!);
      await modal.locator('#challenge-message-game').fill(`${callText} (игра)`);
      await modal.locator('[data-testid=challenge-submit]').click();
      await modal.locator('.alert--success').filter({ hasText: 'Вызов отправлен команде «Титан»' }).waitFor({ timeout: 10000 });
      await stormCap.locator('.modal__close').click();

      await open(titanCap, '/account?tab=mail');
      const item = titanCap.locator('[data-testid=team-mail-item]').filter({ hasText: `${callText} (игра)` }).first();
      await item.waitFor({ timeout: 15000 });
      await item.locator('textarea').fill(acceptNote);
      await item.locator('button').filter({ hasText: 'Принять вызов' }).click();
      await titanCap.waitForFunction((note) => {
        const t = document.body.textContent ?? '';
        return t.includes(note as string) && t.includes('Принят');
      }, acceptNote, { timeout: 15000 });

      await open(stormCap, '/account?tab=mail');
      await stormCap.waitForSelector('[data-testid=team-mail-item]', { timeout: 15000 });
      const accepted = stormCap.locator('[data-testid=team-mail-item]').filter({ hasText: acceptNote }).first();
      check((await accepted.count()) === 1, 'подтверждение принятия не пришло в почту «Шторма»');
      check(((await accepted.textContent()) ?? '').includes('Вызов принят'), 'в письме нет заголовка о принятии вызова');
    });

    await stormCtx.close(); await titanCtx.close(); await titanMemberCtx.close();
  }

  // ── 4. Донаты и спонсорство ─────────────────────────────────────────────
  console.log('\nДонаты и спонсорство');
  {
    const { ctx, page } = await newContext(browser);
    await step('Кнопка «Поддержать»: выбор «Донат/Спонсорство» и окно-объяснение', async () => {
      await open(page, '/');
      await page.locator('.header-support').click();
      await page.waitForSelector('.modal');
      check(((await page.locator('.modal').textContent()) ?? '').includes('Донат'), 'в модалке нет варианта «Донат»');
      await page.locator('.modal button').filter({ hasText: 'Спонсорство' }).click();
      await page.waitForFunction(() => (document.querySelector('.modal')?.textContent ?? '').includes('Что значит стать спонсором'), undefined, { timeout: 5000 });
      check(((await page.locator('.modal').textContent()) ?? '').includes('15 000'), 'нет минимальной суммы для игрока');
      await page.locator('.modal__close').click();
    });
    await step('Донат: создание платежа, демо-оплата, чек на почту', async () => {
      await open(page, '/support?tab=donate');
      await page.fill('#don-name', `Донатер ${TS}`);
      await page.fill('#don-email', `donor.${TS}@test.local`);
      await page.fill('#don-amount', '1200');
      await page.fill('#don-message', 'Тестовый донат e2e');
      await page.locator('button[type=submit]').filter({ hasText: 'Перейти к оплате' }).click();
      await page.waitForURL('**/support/checkout/**', { timeout: 15000 });
      check((await bodyText(page)).includes('Ожидает оплаты'), 'нет статуса «Ожидает оплаты»');
      await page.locator('button').filter({ hasText: '(демо)' }).click();
      await page.waitForSelector('.alert--success', { timeout: 15000 });
      const text = await bodyText(page);
      check(text.includes('Оплачен') && text.includes('Чек отправлен'), 'после демо-оплаты нет подтверждения и чека');
    });
    await step('Заявка на спонсорство: отклонение суммы ниже минимума и успешная отправка', async () => {
      await open(page, '/support?tab=sponsor');
      await page.fill('#sp-name', `Тест Спонсор ${TS}`);
      await page.fill('#sp-company', `ООО Тест ${TS}`);
      await page.fill('#sp-email', `sponsor.${TS}@test.local`);
      await selectByText(page, '#sp-target-id', 'Шторм');
      await page.fill('#sp-amount', '1000');
      await page.locator('button[type=submit]').filter({ hasText: 'Отправить заявку' }).click();
      await page.waitForSelector('.alert--error', { timeout: 10000 });
      check(((await page.locator('.alert--error').textContent()) ?? '').includes('Минимальная сумма'), 'сервер не отклонил сумму ниже минимума');
      await page.fill('#sp-amount', '90000');
      await page.locator('button[type=submit]').filter({ hasText: 'Отправить заявку' }).click();
      await page.waitForSelector('.alert--success', { timeout: 10000 });
      check(((await page.locator('.alert--success').textContent()) ?? '').includes('отправлена'), 'нет подтверждения отправки заявки');
    });
    await ctx.close();
  }

  // ── 5. Админ-панель ─────────────────────────────────────────────────────
  console.log('\nАдмин-панель: вход, матчи, новости, спонсоры, пользователи, турниры');
  {
    const { ctx: adminCtx, page: admin } = await newContext(browser);
    let createdMatchId = 0;
    let baseStorm = 0;
    let baseTitan = 0;
    const newsTitle = `E2E новость ${TS}`;
    let newsSlug = '';

    await step('Вход сотрудника: код → логин/пароль; повторное использование кода отклоняется', async () => {
      const code = freshAdminCode('admin');
      await staffLogin(admin, code, 'admin', 'Admin123!');
      await waitText(admin, 'Обзор лиги', true);
      const backup = await admin.evaluate(async () => {
        const r = await fetch('/api/admin/backup');
        const b = new Uint8Array(await r.arrayBuffer());
        return { status: r.status, cd: r.headers.get('content-disposition') ?? '', head: String.fromCharCode(...b.slice(0, 15)), len: b.length };
      });
      check(backup.status === 200 && backup.cd.includes('attachment') && backup.head === 'SQLite format 3' && backup.len > 10000, 'бэкап БД из админки не отдаётся');
      const { ctx: c2, page: p2 } = await newContext(browser);
      await open(p2, '/login?role=staff', 'domcontentloaded');
      await p2.fill('#staff-code', code);
      await p2.locator('form button[type=submit]').click();
      await p2.waitForSelector('.alert--error', { timeout: 10000 });
      check(((await p2.locator('.alert--error').textContent()) ?? '').includes('недействителен'), 'использованный код не был отклонён');
      await c2.close();
    });

    await step('Все разделы админ-панели открываются (200) без ошибок', async () => {
      for (const p of ['/admin', '/admin/matches', '/admin/matches/new', '/admin/matches/16', '/admin/news', '/admin/news/new', '/admin/news/1', '/admin/teams', '/admin/players', '/admin/users', '/admin/applications', '/admin/staff', '/admin/modes', '/admin/rules', '/admin/integrations', '/admin/sponsors', '/admin/seasons', '/admin/audit']) {
        const status = await open(admin, p, 'domcontentloaded');
        await admin.waitForTimeout(200);
        check(status === 200, `${p} вернул ${status}`);
        check(!(await bodyText(admin)).includes('Что-то пошло не по плану'), `${p}: сработал error boundary`);
      }
    });

    await step('Заявка на вступление в лигу: форма /join → ВК-лог → админка, статус, заметка, удаление', async () => {
      const joinName = `E2E Заявитель ${TS}`;
      await open(admin, '/join', 'domcontentloaded');
      await admin.waitForFunction(() => /Сколько будет/.test(document.body.textContent ?? ''), undefined, { timeout: 15000 });
      await admin.waitForTimeout(200);
      const formText = (await admin.locator('form').textContent()) ?? '';
      const cm = /Сколько будет (\d+) ([+−×-]) (\d+)\?/.exec(formText);
      check(cm, 'Не найден вопрос CAPTCHA на /join');
      const ca = Number(cm![1]); const cb = Number(cm![3]);
      const cans = cm![2] === '+' ? ca + cb : cm![2] === '−' || cm![2] === '-' ? ca - cb : ca * cb;
      await admin.fill('#join-name', joinName);
      await admin.fill('#join-contact', '+7 900 555-11-22');
      await admin.fill('#join-email', `join.${TS}@test.local`);
      await admin.selectOption('#join-position', 'FWD');
      await admin.fill('#join-message', `Тестовая заявка e2e ${TS}`);
      await admin.locator('input[placeholder="Ответ"]').fill(String(cans));
      await admin.check('#join-consent');
      await admin.locator('form button[type=submit]').filter({ hasText: 'Отправить заявку' }).click();
      await admin.waitForSelector('[data-testid=join-success]', { timeout: 15000 });
      check(((await admin.locator('[data-testid=join-success]').textContent()) ?? '').includes('Заявка отправлена'), 'нет подтверждения отправки заявки');

      // Уведомление уходит в ВК; без VK_TOKEN — пишется в data/vk-notifications.log
      const logPath = path.join(process.cwd(), 'data', 'vk-notifications.log');
      let logged = false;
      for (let i = 0; i < 24; i++) {
        if (fs.existsSync(logPath) && fs.readFileSync(logPath, 'utf8').includes(joinName)) { logged = true; break; }
        await admin.waitForTimeout(250);
      }
      check(logged, 'заявка не попала в VK-уведомление (data/vk-notifications.log)');

      const appApi = (r: import('playwright-core').Response) => /\/api\/admin\/league-applications\/\d+$/.test(new URL(r.url()).pathname);
      await open(admin, '/admin/applications');
      const card = admin.locator('[data-testid=league-application]').filter({ hasText: joinName });
      check((await card.count()) === 1, 'заявка не появилась в админке «Заявки в лигу»');
      const [acceptResp] = await Promise.all([
        admin.waitForResponse((r) => appApi(r) && r.request().method() === 'PATCH', { timeout: 15000 }),
        card.locator('button').filter({ hasText: 'Принять' }).click(),
      ]);
      check(acceptResp.ok(), `не удалось принять заявку: HTTP ${acceptResp.status()}`);
      await admin.waitForFunction((name) => {
        const el = Array.from(document.querySelectorAll('[data-testid=league-application]')).find((x) => (x.textContent ?? '').includes(name as string));
        return !!el && (el.textContent ?? '').includes('Принята');
      }, joinName, { timeout: 15000 });

      const card2 = admin.locator('[data-testid=league-application]').filter({ hasText: joinName });
      await card2.locator('textarea').fill('E2E: связались, пригласили на матч');
      const [noteResp] = await Promise.all([
        admin.waitForResponse((r) => appApi(r) && r.request().method() === 'PATCH', { timeout: 15000 }),
        card2.locator('button').filter({ hasText: 'Сохранить заметку' }).click(),
      ]);
      check(noteResp.ok(), `не удалось сохранить заметку: HTTP ${noteResp.status()}`);
      await admin.waitForTimeout(600);
      await card2.locator('button').filter({ hasText: 'Удалить' }).click();
      await admin.waitForFunction((name) => !Array.from(document.querySelectorAll('[data-testid=league-application]')).some((x) => (x.textContent ?? '').includes(name as string)), joinName, { timeout: 15000 });

      await open(admin, '/admin/audit');
      const auditText = await bodyText(admin);
      check(auditText.includes('league_application.status') && auditText.includes('league_application.delete'), 'действия с заявкой не попали в журнал аудита');
    });

    await step('Интеграции: статусы ВК/платежей/почты и безопасные тестовые отправки', async () => {
      await open(admin, '/admin/integrations');
      const text = await bodyText(admin);
      check(text.includes('ВКонтакте') && text.includes('Платежи') && text.includes('Почта') && text.includes('Система'), 'на странице интеграций нет блоков');
      check(text.includes('PAYMENT_PROVIDER') && text.includes('demo'), 'не показан активный платёжный провайдер');
      await admin.locator('[data-testid=test-vk-btn]').click();
      await admin.locator('[data-testid=integration-vk] .alert').waitFor({ timeout: 15000 });
      const vkAlert = (await admin.locator('[data-testid=integration-vk] .alert').first().textContent()) ?? '';
      check(vkAlert.length > 15, 'нет результата тестовой отправки в ВК');
      await admin.locator('[data-testid=test-mail-btn]').click();
      await admin.locator('[data-testid=integration-mail] .alert').waitFor({ timeout: 15000 });
      const mailAlert = (await admin.locator('[data-testid=integration-mail] .alert').first().textContent()) ?? '';
      check(mailAlert.includes('журнал') || mailAlert.includes('Resend'), 'нет результата тестового письма');
      await admin.waitForTimeout(400);
    });

    await step('Админ редактирует игрока и команду прямо из их профилей', async () => {
      await open(admin, '/players/1');
      await admin.getByRole('button', { name: 'Редактировать игрока' }).click();
      await admin.waitForSelector('#pqe-bio');
      const bio = `E2E-био-${TS}`;
      await admin.fill('#pqe-bio', bio);
      await admin.locator('.modal button[type=submit]').click();
      await admin.waitForFunction((m) => !document.querySelector('.modal') && (document.body.textContent ?? '').includes(m as string), bio, { timeout: 15000 });
      await open(admin, '/players/1');
      check((await bodyText(admin)).includes(bio), 'новое «О себе» не сохранилось в профиле игрока');

      await open(admin, '/teams/1');
      await admin.getByRole('button', { name: 'Редактировать команду' }).click();
      await admin.waitForSelector('#tqe-city');
      const city = `Город-${TS}`;
      await admin.fill('#tqe-city', city);
      await admin.locator('.modal button[type=submit]').click();
      await admin.waitForFunction((c) => !document.querySelector('.modal') && (document.body.textContent ?? '').includes(c as string), city, { timeout: 15000 });
      await open(admin, '/teams/1');
      check((await bodyText(admin)).includes(city), 'новый город не сохранился в профиле команды');
    });

    await step('Матч: создание через редактор → очки в топах пересчитываются автоматически', async () => {
      baseStorm = await teamPoints(admin, 1);
      baseTitan = await teamPoints(admin, 2);
      await open(admin, '/admin/matches/new');
      await selectByText(admin, '#me-home', 'Шторм');
      await selectByText(admin, '#me-away', 'Титан');
      const auto = admin.locator('button').filter({ hasText: 'Автосостав 6+2' });
      await auto.nth(0).click();
      await auto.nth(1).click();
      await admin.fill('#me-hs', '2');
      await admin.fill('#me-as', '1');
      const homeCard = admin.locator('.lineup-team').nth(0);
      const awayCard = admin.locator('.lineup-team').nth(1);
      await homeCard.locator('.lineup-player').nth(0).locator('input[type=number]').nth(0).fill('2');
      await homeCard.locator('.lineup-player').nth(1).locator('input[type=number]').nth(1).fill('1');
      await awayCard.locator('.lineup-player').nth(0).locator('input[type=number]').nth(0).fill('1');
      const mvpValue = await admin.locator('#me-mvp option').nth(1).getAttribute('value');
      await admin.locator('#me-mvp').selectOption(mvpValue!);
      await waitText(admin, 'Данные корректны', true);
      await admin.locator('button[type=submit]').filter({ hasText: 'Создать матч и начислить очки' }).click();
      await admin.waitForURL(/\/admin\/matches\/\d+$/, { timeout: 20000 });
      createdMatchId = Number(admin.url().split('/').pop());
      await waitText(admin, 'История изменений', true);
      const s1 = await teamPoints(admin, 1); const t1 = await teamPoints(admin, 2);
      check(s1 === baseStorm + 6, `очки «Шторма» не выросли на 6: ${baseStorm} → ${s1}`);
      check(t1 === baseTitan + 1, `очки «Титана» не выросли на 1: ${baseTitan} → ${t1}`);
    });

    await step('Матч: правка на ничью пересчитывает очки, откат к v1 возвращает победные очки', async () => {
      await open(admin, `/admin/matches/${createdMatchId}`);
      await admin.fill('#me-hs', '1');
      const homeCard = admin.locator('.lineup-team').nth(0);
      await homeCard.locator('.lineup-player').nth(0).locator('input[type=number]').nth(0).fill('1');
      await waitText(admin, 'Данные корректны', true);
      await admin.locator('button[type=submit]').filter({ hasText: 'Сохранить и пересчитать' }).click();
      await admin.waitForFunction(() => (document.querySelector('[role=status]')?.textContent ?? '').includes('обновлена'), undefined, { timeout: 15000 });
      const sd = await teamPoints(admin, 1); const td = await teamPoints(admin, 2);
      check(sd === baseStorm + 3, `ничья: очки «Шторма» не +3 (${sd} vs ${baseStorm + 3})`);
      check(td === baseTitan + 3, `ничья: очки «Титана» не +3 (${td} vs ${baseTitan + 3})`);
      await open(admin, `/admin/matches/${createdMatchId}`);
      check((await admin.locator('.revision-row').count()) >= 2, 'в истории нет двух ревизий');
      await admin.locator('button').filter({ hasText: 'Откатить к v1' }).click();
      await admin.waitForFunction(() => (document.querySelector('[role=status]')?.textContent ?? '').includes('откатана'), undefined, { timeout: 20000 });
      await admin.waitForTimeout(600);
      const sr = await teamPoints(admin, 1); const tr = await teamPoints(admin, 2);
      check(sr === baseStorm + 6, `откат не восстановил очки «Шторма» (+6): ${sr} vs ${baseStorm + 6}`);
      check(tr === baseTitan + 1, `откат не восстановил очки «Титана» (+1): ${tr} vs ${baseTitan + 1}`);
    });

    await step('Матч: удаление в корзину, восстановление из ревизии, финальное удаление', async () => {
      await open(admin, `/admin/matches/${createdMatchId}`);
      await admin.locator('button').filter({ hasText: 'Удалить матч' }).first().click();
      await admin.waitForURL('**/admin/matches', { timeout: 15000 });
      check((await teamPoints(admin, 1)) === baseStorm, 'после удаления матча очки «Шторма» не вернулись к базовым');
      await open(admin, '/admin/matches?season=all&deleted=1');
      const delRow = admin.locator('tbody tr').filter({ hasText: 'Удалён' }).filter({ hasText: 'Шторм — Титан' }).first();
      check((await delRow.count()) === 1, 'удалённый матч не найден в корзине');
      await delRow.locator('button').filter({ hasText: 'Восстановить' }).click();
      await admin.waitForSelector('.alert--success', { timeout: 15000 });
      await admin.waitForTimeout(700);
      await open(admin, '/admin/matches?season=all');
      check((await admin.locator('tbody tr').filter({ hasText: 'Шторм — Титан' }).count()) >= 1, 'восстановленный матч не появился в списке');
      check((await teamPoints(admin, 1)) === baseStorm + 6, 'после восстановления очки «Шторма» не +6');
      await open(admin, `/admin/matches/${createdMatchId}`);
      await admin.locator('button').filter({ hasText: 'Удалить матч' }).first().click();
      await admin.waitForURL('**/admin/matches', { timeout: 15000 });
      check((await teamPoints(admin, 1)) === baseStorm, 'после финального удаления очки «Шторма» не вернулись к базовым');
    });

    await step('Новости: создание с загрузкой изображения, публикация и отображение на сайте', async () => {
      await open(admin, '/admin/news/new');
      await admin.fill('#ne-title', newsTitle);
      await admin.fill('#ne-excerpt', 'Короткое описание e2e-новости для проверки публикации.');
      await admin.fill('#ne-body', 'Первый абзац тестовой новости.\n\nВторой абзац тестовой новости с подробностями для читателей.');
      await admin.fill('#ne-link-label', 'Смотреть топы');
      await admin.fill('#ne-link', '/top');
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
      const tmpPng = path.join(os.tmpdir(), `tw-e2e-${TS}.png`);
      fs.writeFileSync(tmpPng, png);
      await admin.locator('input[type=file]').first().setInputFiles(tmpPng);
      await admin.waitForFunction(() => !!document.querySelector('img[alt="Обложка новости"]'), undefined, { timeout: 15000 });
      await admin.locator('button[type=submit]').filter({ hasText: 'Сохранить и опубликовать' }).click();
      await admin.waitForURL(/\/admin\/news\/\d+$/, { timeout: 20000 });
      fs.unlinkSync(tmpPng);
      await admin.waitForSelector('a:has-text("Открыть на сайте")', { timeout: 10000 });
      const href = await admin.locator('a').filter({ hasText: 'Открыть на сайте' }).first().getAttribute('href');
      newsSlug = (href ?? '').split('/news/')[1] ?? '';
      check(newsSlug.length > 3, 'не удалось получить slug созданной новости');
      const { ctx: pubCtx, page: pub } = await newContext(browser);
      await open(pub, '/news');
      check((await bodyText(pub)).includes(newsTitle), 'новость не появилась в ленте');
      await open(pub, `/news/${newsSlug}`);
      check((await pub.locator('img[src^="/uploads/news/"]').count()) >= 1, 'нет загруженной обложки');
      check((await bodyText(pub)).includes('Первый абзац тестовой новости'), 'нет текста новости');
      check((await pub.locator('a.btn-primary').filter({ hasText: 'Смотреть топы' }).count()) === 1, 'нет кнопки-ссылки под новостью');
      await pubCtx.close();
    });

    await step('Спонсоры: смена статуса e2e-заявки, создание спонсора из заявки, удаление', async () => {
      await open(admin, '/admin/sponsors');
      const card = admin.locator('.card').filter({ hasText: `Тест Спонсор ${TS}` }).first();
      check((await card.count()) === 1, 'e2e-заявка не найдена в админке');
      await card.locator('select').selectOption('negotiating');
      await card.locator('input').first().fill('Связались, согласуем макет');
      await card.locator('button').filter({ hasText: 'Обновить' }).click();
      await admin.waitForSelector('.alert--success', { timeout: 10000 });
      await admin.waitForTimeout(800);
      const card2 = admin.locator('.card').filter({ hasText: `Тест Спонсор ${TS}` }).first();
      await card2.locator('button').filter({ hasText: 'Создать спонсора из заявки' }).click();
      await admin.waitForSelector('.modal');
      check(((await admin.locator('.modal input').first().inputValue()) ?? '').includes(`ООО Тест ${TS}`), 'модалка не предзаполнена из заявки');
      await admin.locator('.modal button[type=submit]').click();
      // Спонсор создаётся с названием компании из заявки («ООО Тест …»)
      await admin.waitForFunction((t) => {
        const tables = Array.from(document.querySelectorAll('table'));
        return !document.querySelector('.modal') && tables.some((tb) => (tb.textContent ?? '').includes(t as string));
      }, `ООО Тест ${TS}`, { timeout: 15000 });
      await admin.waitForFunction((t) => Array.from(document.querySelectorAll('tbody tr')).some((tr) => (tr.textContent ?? '').includes(t as string) && (tr.textContent ?? '').includes('Активен сейчас')), `ООО Тест ${TS}`, { timeout: 10000 });
      const sponsorRow = admin.locator('tbody tr').filter({ hasText: `ООО Тест ${TS}` }).first();
      await sponsorRow.locator('button').filter({ hasText: 'Удалить' }).click();
      await admin.waitForFunction((t) => !Array.from(document.querySelectorAll('tbody tr')).some((tr) => (tr.textContent ?? '').includes(t as string)), `ООО Тест ${TS}`, { timeout: 15000 });
    });

    await step('Турнир: повторный расчёт итогов «Кубка декабря» (идемпотентность)', async () => {
      await open(admin, '/admin/modes');
      const recalcBtn = admin.locator('button').filter({ hasText: 'Пересчитать итоги турнира' }).first();
      await recalcBtn.scrollIntoViewIfNeeded();
      await recalcBtn.click();
      const confirmBtn = admin.locator('button').filter({ hasText: 'Перезаписать итоги и пересчитать' }).first();
      await confirmBtn.click();
      await admin.waitForFunction(() => (document.querySelector('[role=status]')?.textContent ?? '').includes('пересчитан'), undefined, { timeout: 20000 });
    });

    await step('Пользователи: создание и удаление пользователя администратором', async () => {
      await open(admin, '/admin/users');
      const email = `e2e.user.${TS}@test.local`;
      await admin.fill('#au-name', `E2E Пользователь ${TS}`);
      await admin.fill('#au-email', email);
      await admin.fill('#au-pass', 'Userpass1');
      await admin.locator('button[type=submit]').filter({ hasText: 'Создать пользователя' }).click();
      await admin.waitForSelector('.alert--success', { timeout: 10000 });
      await admin.waitForTimeout(900);
      await admin.fill('#au-q', email);
      await admin.waitForTimeout(500);
      const row = admin.locator('tbody tr').filter({ hasText: email });
      check((await row.count()) === 1, 'созданный пользователь не найден');
      await row.locator('button').filter({ hasText: 'Сбросить пароль' }).click();
      await admin.waitForSelector('[data-testid=reset-password-value]', { timeout: 15000 });
      const resetPwd = ((await admin.locator('[data-testid=reset-password-value]').textContent()) ?? '').trim();
      check(resetPwd.length >= 8 && resetPwd !== 'Userpass1', 'админ не получил новый пароль пользователя');
      const { ctx: reloginCtx, page: reloginPage } = await newContext(browser);
      await open(reloginPage, '/login', 'domcontentloaded');
      const relogin = await reloginPage.evaluate(async ([e, p]) => {
        const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: e, password: p }) });
        return r.status;
      }, [email, resetPwd] as [string, string]);
      await reloginCtx.close();
      check(relogin === 200, `вход с новым паролем после сброса не удался (HTTP ${relogin})`);
      await row.locator('button').filter({ hasText: 'Удалить' }).click();
      await admin.waitForFunction((t) => !Array.from(document.querySelectorAll('tbody tr')).some((tr) => (tr.textContent ?? '').includes(t as string)), email, { timeout: 15000 });
    });

    await step('Журнал аудита содержит действия с матчами, новостями, спонсорами и пользователями', async () => {
      await open(admin, '/admin/audit');
      const text = await bodyText(admin);
      check(text.includes('match.create') && text.includes('match.rollback'), 'в аудите нет операций с матчами');
      check(text.includes('news.publish'), 'в аудите нет публикации новости');
      check(text.includes('sponsor.update') || text.includes('sponsor.create'), 'в аудите нет операций со спонсорами');
      check(text.includes('user.create') && text.includes('user.delete'), 'в аудите нет операций с пользователями');
    });
    await step('Сезон: администратор завершает текущий сезон и запускает следующий', async () => {
      await open(admin, '/admin/seasons');
      await admin.locator('[data-testid=season-active] button').filter({ hasText: 'Завершить сезон' }).click();
      await admin.locator('button').filter({ hasText: 'Да, архивировать сезон' }).click();
      await admin.waitForSelector('[data-testid=season-pending] [data-testid=season-start]', { timeout: 20000 });
      check(((await admin.locator('[data-testid=season-pending]').textContent()) ?? '').includes('Сезон'), 'нет карточки ожидающего сезон');
      await admin.locator('[data-testid=season-start]').click();
      await admin.waitForSelector('[data-testid=season-active]', { timeout: 20000 });
      check(((await admin.locator('[data-testid=season-active]').textContent()) ?? '').includes('Активный сезон'), 'сезон не запустился');
      await open(admin, '/admin/audit');
      const auditText = await bodyText(admin);
      check(auditText.includes('season.rollover') && auditText.includes('season.start'), 'действия сезона не попали в журнал аудита');
    });
    await adminCtx.close();
  }

  // ── 6. Единый уровень администратора ────────────────────────────────────
  console.log('\nСотрудники: единый уровень администратора');
  {
    const { ctx: adminCtx, page: admin } = await newContext(browser);
    const { ctx: secondCtx, page: second } = await newContext(browser);
    const loginName = `e2e_admin_${TS}`;
    let code = '';
    await step('Админ создаёт второго администратора и получает одноразовый код', async () => {
      await staffLogin(admin, freshAdminCode('admin'), 'admin', 'Admin123!');
      await open(admin, '/admin/staff?add=1');
      await admin.fill('#st-name', `E2E Админ ${TS}`);
      await admin.fill('#st-email', `${loginName}@test.local`);
      await admin.fill('#st-login', loginName);
      await admin.fill('#st-pass', 'Secondpass1');
      check((await admin.locator('#st-level').count()) === 0, 'выбор уровня доступа должен быть убран');
      await admin.locator('button[type=submit]').filter({ hasText: 'Создать и выдать код' }).click();
      await admin.waitForFunction(() => /TW-[A-Z0-9]{4}-[A-Z0-9]{4}/.test(document.body.textContent ?? ''), undefined, { timeout: 15000 });
      code = /TW-[A-Z0-9]{4}-[A-Z0-9]{4}/.exec(await bodyText(admin))?.[0] ?? '';
      check(code.length > 5, 'код администратора не найден');
      await admin.waitForTimeout(900);
      const rowText = (await admin.locator('tbody tr').filter({ hasText: loginName }).first().textContent()) ?? '';
      check(rowText.includes('Активен'), `код не отмечен активным в таблице сотрудников: ${rowText.slice(0, 160)}`);
    });
    await step('Второй администратор входит и имеет доступ ко всем разделам, включая матчи, сотрудников, досье и сезоны', async () => {
      await staffLogin(second, code, loginName, 'Secondpass1');
      const text = await bodyText(second);
      check(text.includes('Обзор лиги'), 'второй администратор не попал в обзор');
      for (const section of ['Матчи и статистика', 'Новости', 'Сотрудники', 'Режимы и турниры', 'Досье и правила', 'Сезоны и архив']) {
        check(text.includes(section), `в меню администратора нет раздела «${section}»`);
      }
      for (const p of ['/admin/matches', '/admin/staff', '/admin/rules', '/admin/seasons', '/admin/audit']) {
        const status = await open(second, p, 'domcontentloaded');
        await second.waitForTimeout(250);
        check(status === 200 && !second.url().includes('denied=1'), `администратор не может открыть ${p}: ${status} ${second.url()}`);
      }
      await open(second, '/admin/news/new');
      check((await second.locator('#ne-title').count()) === 1, 'администратор не может открыть редактор новостей');
    });
    await step('Админ удаляет тестового администратора', async () => {
      await open(admin, '/admin/staff');
      const row = admin.locator('tbody tr').filter({ hasText: loginName });
      check((await row.count()) === 1, 'администратор не найден в списке');
      await row.locator('button').filter({ hasText: 'Удалить' }).click();
      await admin.waitForSelector('.alert--success', { timeout: 10000 });
      await admin.waitForFunction((t) => !Array.from(document.querySelectorAll('tbody tr')).some((tr) => (tr.textContent ?? '').includes(t as string)), loginName, { timeout: 15000 });
    });
    await adminCtx.close(); await secondCtx.close();
  }

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n══════════════════════════════════════════════════════════`);
  console.log(`E2E: ${results.length - failed.length} успешно, ${failed.length} с ошибками (всего ${results.length})`);
  if (failed.length) {
    console.log('\nПроваленные шаги:');
    for (const f of failed) console.log(` - ${f.name}: ${f.error}`);
    process.exit(1);
  }
}

main().catch((e) => { console.error('Критическая ошибка E2E:', e); process.exit(1); });
