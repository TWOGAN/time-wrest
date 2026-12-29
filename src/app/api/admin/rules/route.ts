import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { run, withTx } from '@/lib/db';
import { DEFAULT_RULES } from '@/lib/scoring';
import { SETTING_DEFINITIONS, getRuleDefinitions, getSettings } from '@/lib/settings';
import { recalculateSeason } from '@/lib/ratings';
import { ensureCurrentSeason } from '@/lib/season';
import { logAudit } from '@/lib/audit';
import { badRequest } from '@/lib/errors';
import { nowIso } from '@/lib/utils';

const schema = z.object({
  rules: z.array(z.object({ key: z.string(), value: z.coerce.number().int('Коэффициент должен быть целым числом').min(-1000).max(10000) })).optional(),
  settings: z.array(z.object({ key: z.string(), value: z.string().max(300) })).optional(),
});

/** «Досье»: изменение коэффициентов и настроек (только суперадмин). Сохранение → пересчёт сезона. */
export const PUT = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'rules.manage');
  const b = await parseBody(req, schema);
  const beforeRules = getRuleDefinitions();
  const beforeSettings = getSettings();
  const validRuleKeys = new Set(DEFAULT_RULES.map((r) => r.key));
  const validSettings = new Map(SETTING_DEFINITIONS.map((s) => [s.key, s]));
  for (const r of b.rules ?? []) if (!validRuleKeys.has(r.key)) throw badRequest(`Неизвестный коэффициент: ${r.key}`);
  for (const s of b.settings ?? []) {
    const def = validSettings.get(s.key);
    if (!def) throw badRequest(`Неизвестная настройка: ${s.key}`);
    if (def.type === 'number') {
      const n = Number(s.value);
      if (!Number.isFinite(n) || n < 0) throw badRequest(`Настройка «${def.label}» должна быть неотрицательным числом.`);
    }
  }
  if ((b.rules ?? []).length === 0 && (b.settings ?? []).length === 0) throw badRequest('Нет изменений для сохранения.');

  const recalc = withTx(() => {
    const now = nowIso();
    for (const r of b.rules ?? []) {
      const old = beforeRules.find((x) => x.key === r.key)?.value;
      if (old === r.value) continue;
      run('UPDATE scoring_rules SET value = ?, updated_at = ? WHERE key = ?', r.value, now, r.key);
    }
    for (const s of b.settings ?? []) {
      if (beforeSettings[s.key] === s.value) continue;
      if (!validSettings.has(s.key)) continue;
      run('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at', s.key, s.value.trim(), now);
    }
    const season = ensureCurrentSeason();
    return recalculateSeason(season.id);
  });

  const afterRules = getRuleDefinitions();
  const afterSettings = getSettings();
  const ruleChanges = (b.rules ?? []).filter((r) => beforeRules.find((x) => x.key === r.key)?.value !== r.value);
  const settingChanges = (b.settings ?? []).filter((s) => beforeSettings[s.key] !== s.value);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'rules.update', entityType: 'settings', entityId: null,
    summary: `Обновлено «Досье»: коэффициентов — ${ruleChanges.length}, настроек — ${settingChanges.length}. Рейтинг пересчитан.`,
    details: {
      rules: ruleChanges.map((c) => ({ key: c.key, label: afterRules.find((x) => x.key === c.key)?.label, before: beforeRules.find((x) => x.key === c.key)?.value, after: c.value })),
      settings: settingChanges.map((c) => ({ key: c.key, before: beforeSettings[c.key], after: c.value })),
    },
    ip: getIp(req),
  });

  return ok({ recalc, message: `Настройки сохранены. Рейтинг пересчитан (${recalc.matches} матчей, ${recalc.ratedPlayers} игроков, ${recalc.ratedTeams} команд).` });
});
