import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Изолированная БД для интеграционных тестов заявок в лигу
const dbFile = path.join(os.tmpdir(), `tw-league-apps-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.DB_PATH = dbFile;
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-league-apps-0123456789abcdef';
process.env.DATA_DIR = path.join(os.tmpdir(), `tw-league-apps-data-${Date.now()}`);

import { run, closeDb } from '../../src/lib/db';
import {
  createLeagueApplication,
  getLeagueApplication,
  listLeagueApplications,
  countLeagueApplications,
  updateLeagueApplication,
  deleteLeagueApplication,
} from '../../src/lib/league-applications';
import {
  parseVkTarget,
  vkProfileUrl,
  contactHref,
  LEAGUE_APPLICATION_STATUS_LABELS,
  LEAGUE_APPLICATION_GOAL_LABELS,
} from '../../src/lib/league-applications-shared';

afterAll(() => {
  closeDb();
  for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) {
    try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
  }
});

describe('VK-контакт для уведомлений: разбор значения из настроек', () => {
  it('распознаёт числовой ID, id-ссылку и мобильную ссылку', () => {
    expect(parseVkTarget('104427143')).toMatchObject({ kind: 'numeric', value: '104427143' });
    expect(parseVkTarget('id777')).toMatchObject({ kind: 'numeric', value: '777' });
    expect(parseVkTarget('https://vk.com/id123456')).toMatchObject({ kind: 'numeric', value: '123456' });
    expect(parseVkTarget('m.vk.com/id987?z=photo-1')).toMatchObject({ kind: 'numeric', value: '987' });
  });

  it('распознаёт короткое имя личной страницы и ссылку на неё', () => {
    expect(parseVkTarget('durov')).toMatchObject({ kind: 'slug', value: 'durov' });
    expect(parseVkTarget('@durov')).toMatchObject({ kind: 'slug', value: 'durov' });
    expect(parseVkTarget('https://vk.com/durov')).toMatchObject({ kind: 'slug', value: 'durov' });
    expect(parseVkTarget('vk.ru/my_page')).toMatchObject({ kind: 'slug', value: 'my_page' });
  });

  it('пустое значение и мусор — empty', () => {
    expect(parseVkTarget('').kind).toBe('empty');
    expect(parseVkTarget('   ').kind).toBe('empty');
    expect(parseVkTarget('https://example.com/user').kind).toBe('empty');
    expect(parseVkTarget('0').kind).toBe('empty');
  });

  it('строит публичную ссылку на страницу ВК', () => {
    expect(vkProfileUrl('id123')).toBe('https://vk.com/id123');
    expect(vkProfileUrl('durov')).toBe('https://vk.com/durov');
    expect(vkProfileUrl('https://vk.com/myclub')).toBe('https://vk.com/myclub');
    expect(vkProfileUrl('')).toBeNull();
  });
});

describe('Ссылки из поля «контакт» для админки', () => {
  it('телефон, email, VK, Telegram и ссылка', () => {
    expect(contactHref('+7 (900) 123-45-67')).toEqual({ href: 'tel:+79001234567', label: 'телефон' });
    expect(contactHref('user@example.com')).toEqual({ href: 'mailto:user@example.com', label: 'email' });
    expect(contactHref('https://vk.com/id5').href).toBe('https://vk.com/id5');
    expect(contactHref('vk.com/myteam').href).toBe('https://vk.com/myteam');
    expect(contactHref('@mytelegram').href).toBe('https://t.me/mytelegram');
    expect(contactHref('t.me/leaguenews').href).toBe('https://t.me/leaguenews');
  });

  it('нераспознанный текст остаётся без ссылки', () => {
    expect(contactHref('написать в личку').href).toBe('');
    expect(contactHref('').href).toBe('');
  });
});

describe('Заявки на вступление в лигу (БД)', () => {
  const adminId = run(
    "INSERT INTO users (email, password_hash, role, admin_level, display_name, created_at) VALUES ('admin@test.local', 'x', 'admin', 'admin', 'Тест Админ', ?)",
    new Date().toISOString(),
  ).lastInsertRowid;

  it('создаёт заявку со статусом new и сохраняет поля', () => {
    const app = createLeagueApplication({
      name: '  Иван Петров ',
      contact: ' +7 900 000-11-22 ',
      email: 'ivan@example.com',
      goal: 'player',
      position: 'FWD',
      message: ' Хочу играть ',
      source: 'site',
    });
    expect(app.id).toBeGreaterThan(0);
    expect(app.name).toBe('Иван Петров');
    expect(app.contact).toBe('+7 900 000-11-22');
    expect(app.email).toBe('ivan@example.com');
    expect(app.goal).toBe('player');
    expect(app.position).toBe('FWD');
    expect(app.message).toBe('Хочу играть');
    expect(app.status).toBe('new');
    expect(app.processedAt).toBeNull();
    expect(app.processedByName).toBeNull();
    expect(getLeagueApplication(app.id)?.name).toBe('Иван Петров');
  });

  it('не принимает неизвестную позицию и пустые необязательные поля', () => {
    const app = createLeagueApplication({
      name: 'Анна',
      contact: 'vk.com/anna',
      email: '',
      goal: 'team',
      position: 'COACH',
      message: '',
    });
    expect(app.position).toBeNull();
    expect(app.email).toBeNull();
    expect(app.message).toBeNull();
    expect(app.source).toBe('site');
  });

  it('фильтрует по статусу и считает заявки', () => {
    const all = listLeagueApplications();
    expect(all.length).toBeGreaterThanOrEqual(2);
    expect(countLeagueApplications('new')).toBe(all.filter((a) => a.status === 'new').length);
    expect(countLeagueApplications()).toBe(all.length);
    expect(listLeagueApplications('accepted')).toEqual([]);
  });

  it('меняет статус, заметку и обработавшего; возврат в новые сбрасывает processed_at', () => {
    const app = listLeagueApplications('new')[0];
    const updated = updateLeagueApplication(app.id, { status: 'in_progress', adminNote: '  Созвонились  ' }, adminId)!;
    expect(updated.status).toBe('in_progress');
    expect(updated.adminNote).toBe('Созвонились');
    expect(updated.processedBy).toBe(adminId);
    expect(updated.processedByName).toBe('Тест Админ');
    expect(updated.processedAt).toBeTruthy();
    expect(listLeagueApplications('in_progress').some((a) => a.id === app.id)).toBe(true);

    const accepted = updateLeagueApplication(app.id, { status: 'accepted' }, adminId)!;
    expect(accepted.status).toBe('accepted');
    expect(LEAGUE_APPLICATION_STATUS_LABELS[accepted.status]).toBe('Принята');

    const back = updateLeagueApplication(app.id, { status: 'new', adminNote: '   ' }, adminId)!;
    expect(back.status).toBe('new');
    expect(back.adminNote).toBeNull();
    expect(back.processedAt).toBeNull();

    expect(updateLeagueApplication(99999, { status: 'accepted' }, adminId)).toBeNull();
  });

  it('удаляет заявку', () => {
    const app = createLeagueApplication({ name: 'Удаляемый', contact: '+7 900 111-22-33', goal: 'other' });
    expect(deleteLeagueApplication(app.id)).toBe(true);
    expect(getLeagueApplication(app.id)).toBeNull();
    expect(deleteLeagueApplication(app.id)).toBe(false);
  });

  it('подписи целей и статусов заполнены', () => {
    expect(LEAGUE_APPLICATION_GOAL_LABELS.player).toBe('Хочу играть');
    expect(LEAGUE_APPLICATION_GOAL_LABELS.team).toBe('Хочу заявить команду');
    expect(LEAGUE_APPLICATION_STATUS_LABELS.new).toBe('Новая');
    expect(LEAGUE_APPLICATION_STATUS_LABELS.rejected).toBe('Отклонена');
  });
});
