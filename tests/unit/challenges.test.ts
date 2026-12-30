import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(os.tmpdir(), `tw-challenges-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.DB_PATH = dbFile;
process.env.DATA_DIR = path.join(os.tmpdir(), `tw-challenges-data-${Date.now()}`);
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-challenges-0123456789abcdef';

import { closeDb, run, get } from '../../src/lib/db';
import { ensureCurrentSeason, startSeason } from '../../src/lib/season';
import { insertDefaultModes } from '../../src/lib/default-modes';
import { addDays } from '../../src/lib/utils';
import {
  cancelChallenge,
  createChallenge,
  listChallengeTeams,
  listChallengesForTeam,
  listTeamMessages,
  markTeamMailSeen,
  respondToChallenge,
  unreadTeamMailCount,
} from '../../src/lib/challenges';

afterAll(() => {
  closeDb();
  for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) {
    try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
  }
});

interface TestTeam {
  teamId: number;
  captainUserId: number;
  captainPlayerId: number;
  members: Array<{ userId: number; playerId: number }>;
}

function makeTeam(name: string, size: number): TestTeam {
  const now = new Date().toISOString();
  const teamSlug = `t${Math.random().toString(36).slice(2, 8)}`;
  const members: Array<{ userId: number; playerId: number }> = [];
  for (let i = 0; i < size; i++) {
    const email = `${teamSlug}-${i}@test.local`;
    const userId = run(
      "INSERT INTO users (email, password_hash, role, display_name, created_at) VALUES (?, 'x', 'player', ?, ?)",
      email, `${name} Игрок ${i + 1}`, now,
    ).lastInsertRowid;
    const playerId = run(
      "INSERT INTO players (user_id, display_name, position, created_at) VALUES (?, ?, 'MID', ?)",
      userId, `${name} Игрок ${i + 1}`, now,
    ).lastInsertRowid;
    members.push({ userId, playerId });
  }
  const teamId = run(
    "INSERT INTO teams (name, city, created_by, created_at) VALUES (?, 'Тест', ?, ?)",
    name, members[0].userId, now,
  ).lastInsertRowid;
  run('UPDATE teams SET captain_player_id = ? WHERE id = ?', members[0].playerId, teamId);
  members.forEach((m, i) => {
    run(
      "INSERT INTO team_members (team_id, player_id, roster_role, is_captain, joined_at) VALUES (?, ?, ?, ?, ?)",
      teamId, m.playerId, i < 6 ? 'starter' : 'sub', i === 0 ? 1 : 0, now,
    );
  });
  return { teamId, captainUserId: members[0].userId, captainPlayerId: members[0].playerId, members };
}

let seasonId = 0;
let storm: TestTeam;
let titan: TestTeam;
let small: TestTeam;
let firstChallengeId = 0;

describe('Вызовы команд и командная почта', () => {
  it('подготовка: сезон, режимы и команды', () => {
    insertDefaultModes(addDays(new Date(), 25).toISOString());
    const season = ensureCurrentSeason();
    expect(season.status).toBe('upcoming');
    const started = startSeason(season.id, { adminName: 'Тест' });
    seasonId = started.id;
    storm = makeTeam('Шторм', 6);
    titan = makeTeam('Титан', 6);
    small = makeTeam('Малыш', 5);
  });

  it('нельзя бросить вызов без капитана, самому себе или при составе меньше 6', () => {
    expect(() => createChallenge(storm.members[3].userId, { modeSlug: 'rating', toTeamId: titan.teamId })).toThrow(/капитану/);
    expect(() => createChallenge(storm.captainUserId, { modeSlug: 'rating', toTeamId: storm.teamId })).toThrow(/своей команде/);
    expect(() => createChallenge(small.captainUserId, { modeSlug: 'rating', toTeamId: titan.teamId })).toThrow(/минимум 6/);
  });

  it('капитан бросает вызов: он в БД, письмо — в общей почте соперника, дубль запрещён', () => {
    const res = createChallenge(storm.captainUserId, { modeSlug: 'rating', toTeamId: titan.teamId, message: 'Сыграем в субботу?' });
    firstChallengeId = res.challenge.id;
    expect(res.toTeamName).toBe('Титан');
    expect(res.challenge.status).toBe('pending');
    expect(res.challenge.modeSlug).toBe('rating');
    expect(res.challenge.message).toBe('Сыграем в субботу?');

    // у «Титана» появилось письмо с вызовом, и его видит каждый игрок команды
    for (const member of titan.members) {
      expect(unreadTeamMailCount(titan.teamId, member.playerId)).toBe(1);
    }
    expect(unreadTeamMailCount(storm.teamId, storm.members[0].playerId)).toBe(0);
    const captainMail = listTeamMessages(titan.teamId, { viewerIsCaptain: true });
    expect(captainMail).toHaveLength(1);
    expect(captainMail[0].kind).toBe('challenge');
    expect(captainMail[0].title).toContain('Шторм');
    expect(captainMail[0].challenge?.modeName).toBe('Рейтинговый');
    expect(captainMail[0].challenge?.canRespond).toBe(true);
    const memberMail = listTeamMessages(titan.teamId, { viewerIsCaptain: false });
    expect(memberMail[0].challenge?.canRespond).toBe(false);

    // входящий/исходящий список
    expect(listChallengesForTeam(titan.teamId, seasonId, { isCaptain: true })[0].canRespond).toBe(true);
    expect(listChallengesForTeam(storm.teamId, seasonId, { isCaptain: true })[0].canCancel).toBe(true);

    // список соперников не содержит свою команду
    const options = listChallengeTeams(storm.teamId);
    expect(options.some((t) => t.id === storm.teamId)).toBe(false);
    expect(options.some((t) => t.id === titan.teamId && t.rosterCount === 6)).toBe(true);

    // дубль в том же режиме запрещён, в другом режиме — можно
    expect(() => createChallenge(storm.captainUserId, { modeSlug: 'rating', toTeamId: titan.teamId })).toThrow(/уже бросили вызов/);
    expect(() => createChallenge(storm.captainUserId, { modeSlug: 'tournament' as 'game', toTeamId: titan.teamId })).toThrow(/Игра.*Рейтинговый|«Игра» и «Рейтинговый»/);
  });

  it('отказ без причины запрещён; отказ с причиной приходит в почту бросившей команды', () => {
    expect(() => respondToChallenge(titan.members[2].userId, firstChallengeId, 'decline', 'неудобно')).toThrow(/капитану/);
    expect(() => respondToChallenge(titan.captainUserId, firstChallengeId, 'decline', '  ')).toThrow(/причину/);
    const res = respondToChallenge(titan.captainUserId, firstChallengeId, 'decline', 'Не собираемся на выезд');
    expect(res.status).toBe('declined');
    expect(res.responseNote).toBe('Не собираемся на выезд');

    // ответ пришёл в общую почту «Шторма» — каждому игроку команды
    for (const member of storm.members) {
      expect(unreadTeamMailCount(storm.teamId, member.playerId)).toBe(1);
    }
    const mail = listTeamMessages(storm.teamId, { viewerIsCaptain: true });
    expect(mail[0].kind).toBe('challenge_declined');
    expect(mail[0].body).toContain('Не собираемся на выезд');
    expect(mail[0].body).toContain('Шторм');
    // отметка о прочтении индивидуальна для игрока
    markTeamMailSeen(storm.teamId, storm.members[0].playerId);
    expect(unreadTeamMailCount(storm.teamId, storm.members[0].playerId)).toBe(0);
    expect(unreadTeamMailCount(storm.teamId, storm.members[1].playerId)).toBe(1);

    // повторно ответить нельзя
    expect(() => respondToChallenge(titan.captainUserId, firstChallengeId, 'accept')).toThrow(/уже ответили/);
  });

  it('принятие вызова: статус accepted, уведомление в почте соперника, комментарий сохраняется', () => {
    const ch = createChallenge(storm.captainUserId, { modeSlug: 'game', toTeamId: titan.teamId });
    const res = respondToChallenge(titan.captainUserId, ch.challenge.id, 'accept', 'Давайте в 19:00');
    expect(res.status).toBe('accepted');
    const mail = listTeamMessages(storm.teamId, { viewerIsCaptain: false });
    expect(mail[0].kind).toBe('challenge_accepted');
    expect(mail[0].body).toContain('Давайте в 19:00');
    expect(mail[0].challenge?.status).toBe('accepted');
    // в почте «Титана» исходный вызов теперь тоже со статусом «Принят» и не требует ответа
    const titanMail = listTeamMessages(titan.teamId, { viewerIsCaptain: true }).find((m) => m.challenge?.id === ch.challenge.id);
    expect(titanMail?.challenge?.status).toBe('accepted');
    expect(titanMail?.challenge?.canRespond).toBe(false);
  });

  it('капитан может отменить свой вызов; соперник получает уведомление', () => {
    const ch = createChallenge(storm.captainUserId, { modeSlug: 'game', toTeamId: titan.teamId });
    expect(() => cancelChallenge(titan.captainUserId, ch.challenge.id)).toThrow(/капитан команды, которая его отправила/);
    const res = cancelChallenge(storm.captainUserId, ch.challenge.id);
    expect(res.toTeamName).toBe('Титан');
    expect(get<{ status: string }>('SELECT status FROM team_challenges WHERE id = ?', ch.challenge.id)?.status).toBe('cancelled');
    const titanMail = listTeamMessages(titan.teamId, { viewerIsCaptain: true });
    expect(titanMail.some((m) => m.kind === 'challenge_cancelled' && m.challenge?.id === ch.challenge.id)).toBe(true);
    expect(() => cancelChallenge(storm.captainUserId, ch.challenge.id)).toThrow(/нельзя отменить/);
  });
});
