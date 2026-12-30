import { cleanLeagueDatabase } from '../src/lib/clean-start';
import { closeDb } from '../src/lib/db';

/**
 * Полная очистка лиги перед релизом / стартом первого сезона:
 *   npm run clean
 * Опции:
 *   --login admin --email admin@timewrest.ru --name "Иван Иванов" --password "НовыйПароль123"
 *   --reset-password   (сгенерировать новый пароль администратору)
 */
const args = process.argv.slice(2);
function opt(name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
}
const has = (name: string) => args.includes(`--${name}`);

try {
  const res = cleanLeagueDatabase({
    adminLogin: opt('login'),
    adminEmail: opt('email'),
    adminName: opt('name'),
    adminPassword: opt('password'),
    resetAdminPassword: has('reset-password'),
    quiet: true,
  });
  console.log(res.credentialsText);
} catch (err) {
  console.error('[clean] Ошибка:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  closeDb();
}
