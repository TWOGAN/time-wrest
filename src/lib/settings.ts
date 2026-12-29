import { all, get, run, withTx } from './db';
import { DEFAULT_RULES, type RuleDefinition, type RulesMap } from './scoring';
import { SETTING_DEFINITIONS, RULE_CATEGORY_LABELS, type SettingDefinition } from './settings-defs';
import { nowIso } from './utils';

export { SETTING_DEFINITIONS, RULE_CATEGORY_LABELS };
export type { SettingDefinition };

export function getSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of SETTING_DEFINITIONS) out[d.key] = d.defaultValue;
  const rows = all<{ key: string; value: string }>('SELECT key, value FROM settings');
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function getSetting(key: string, fallback = ''): string {
  const row = get<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  if (row) return row.value;
  const def = SETTING_DEFINITIONS.find((d) => d.key === key);
  return def ? def.defaultValue : fallback;
}

export function getNumericSetting(key: string, fallback = 0): number {
  const n = Number(getSetting(key, String(fallback)));
  return Number.isFinite(n) ? n : fallback;
}

export function setSetting(key: string, value: string): void {
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    value,
    nowIso(),
  );
}

/** Гарантирует наличие всех коэффициентов в «досье» (вызывается при инициализации/сидинге). */
export function seedScoringRules(): void {
  withTx(() => {
    for (const r of DEFAULT_RULES) {
      run(
        `INSERT INTO scoring_rules (key, value, label, description, category, sort)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET label = excluded.label, description = excluded.description, category = excluded.category, sort = excluded.sort`,
        r.key, r.value, r.label, r.description, r.category, r.sort,
      );
    }
  });
}

export function getRuleDefinitions(): RuleDefinition[] {
  const rows = all<{ key: string; value: number; label: string; description: string | null; category: string; sort: number }>(
    'SELECT key, value, label, description, category, sort FROM scoring_rules ORDER BY sort, key',
  );
  if (rows.length === 0) return DEFAULT_RULES;
  return rows.map((r) => ({
    key: r.key,
    value: r.value,
    label: r.label,
    description: r.description ?? '',
    category: r.category as RuleDefinition['category'],
    sort: r.sort,
  }));
}

/** Коэффициенты для движка. Недостающие ключи берутся из значений по умолчанию. */
export function getRulesMap(): RulesMap {
  const map: RulesMap = {};
  for (const r of DEFAULT_RULES) map[r.key] = r.value;
  const rows = all<{ key: string; value: number }>('SELECT key, value FROM scoring_rules');
  for (const r of rows) {
    if (r.key in map) map[r.key] = r.value;
  }
  return map;
}


