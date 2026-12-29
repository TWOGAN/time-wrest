import fs from 'node:fs';
import path from 'node:path';
import { get, closeDb, getDataDir } from '../src/lib/db';
import { generateAdminCode } from '../src/lib/auth';

/**
 * Сгенерировать новый одноразовый код входа для сотрудника.
 * Использование: npm run admin:code -- <логин или email>
 */
const identifier = process.argv[2];
if (!identifier) {
  console.error('Укажите логин или email сотрудника: npm run admin:code -- admin');
  process.exit(1);
}
try {
  const user = get<{ id: number; display_name: string; login: string | null; email: string }>(
    "SELECT id, display_name, login, email FROM users WHERE role = 'admin' AND (login = ? COLLATE NOCASE OR email = ? COLLATE NOCASE)",
    identifier,
    identifier,
  );
  if (!user) {
    console.error(`Сотрудник «${identifier}» не найден.`);
    process.exit(1);
  }
  const code = generateAdminCode(user.id, null);
  try {
    fs.appendFileSync(path.join(getDataDir(), 'admin-codes.log'), `${new Date().toISOString()}\t${user.login ?? user.email}\t${code}\n`, 'utf8');
  } catch { /* журнал кодов не критичен */ }
  console.log(`Новый одноразовый код для ${user.display_name} (${user.login ?? user.email}):`);
  console.log(`  ${code}`);
  console.log('Код действует до первого успешного входа. Предыдущие коды отозваны.');
} finally {
  closeDb();
}
