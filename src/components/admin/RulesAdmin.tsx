'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-react';
import type { RuleDefinition } from '@/lib/scoring';
import { RULE_CATEGORY_LABELS, type SettingDefinition } from '@/lib/settings-defs';
import { apiCall } from '@/components/account/shared';

interface Props {
  rules: RuleDefinition[];
  settings: Record<string, string>;
  settingDefs: SettingDefinition[];
  canEdit: boolean;
  seasonName: string;
}

const CATS: Array<RuleDefinition['category']> = ['player', 'team', 'match', 'tournament', 'rating'];

export function RulesAdmin({ rules, settings, settingDefs, canEdit, seasonName }: Props) {
  const router = useRouter();
  const [ruleVals, setRuleVals] = useState<Record<string, string>>(() => Object.fromEntries(rules.map((r) => [r.key, String(r.value)])));
  const [setVals, setSetVals] = useState<Record<string, string>>(() => Object.fromEntries(settingDefs.map((d) => [d.key, settings[d.key] ?? d.defaultValue])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setSuccess('');
    setBusy(true);
    const res = await apiCall('/api/admin/rules', 'PUT', {
      rules: rules.map((r) => ({ key: r.key, value: Number(ruleVals[r.key]) })),
      settings: settingDefs.map((d) => ({ key: d.key, value: String(setVals[d.key] ?? d.defaultValue) })),
    });
    setBusy(false);
    if (!res.ok) { setError(res.fields._ || res.error); return; }
    setSuccess(String(res.data.message ?? 'Настройки сохранены.'));
    router.refresh();
  }

  return (
    <form onSubmit={save}>
      {!canEdit && (
        <div className="alert alert--warn mb-3"><AlertCircle size={17} aria-hidden="true" /><span>Режим просмотра: изменять коэффициенты и настройки «Досье» может только суперадминистратор. Текущие значения используются движком начисления очков.</span></div>
      )}
      {error && <div className="alert alert--error mb-3" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}
      {success && <div className="alert alert--success mb-3" role="status"><CheckCircle2 size={17} aria-hidden="true" /><span>{success}</span></div>}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="small muted" style={{ maxWidth: 640, margin: 0 }}>
          Коэффициенты применяются при каждом сохранении матча. Если изменить значение здесь, рейтинг текущего сезона «{seasonName}» пересчитается сразу — без правки кода.
        </p>
        {canEdit && (
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} Сохранить «Досье» и пересчитать
          </button>
        )}
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        {CATS.map((cat) => (
          <div key={cat} className="admin-card">
            <div className="admin-card__title">{RULE_CATEGORY_LABELS[cat]}</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {rules.filter((r) => r.category === cat).map((r) => (
                <div key={r.key} className="lineup-player" style={{ gridTemplateColumns: 'minmax(0, 1fr) 96px', padding: '0.45rem 0' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--silver-50)', fontSize: '0.9rem' }}>{r.label}</div>
                    <div className="tiny dim">{r.description}</div>
                  </div>
                  <input
                    className="input" type="number" step={1} value={ruleVals[r.key] ?? ''} disabled={!canEdit} required
                    onChange={(e) => setRuleVals({ ...ruleVals, [r.key]: e.target.value })}
                    aria-label={`${r.label} — коэффициент`} style={{ textAlign: 'center', fontWeight: 700, padding: '0.5rem' }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

        <div className="admin-card">
          <div className="admin-card__title">Настройки лиги</div>
          <div style={{ display: 'grid', gap: 10 }}>
            {settingDefs.map((d) => (
              <div key={d.key} className="field">
                <label className="label" htmlFor={`set-${d.key}`}>{d.label}</label>
                <input
                  id={`set-${d.key}`} className="input" type={d.type === 'number' ? 'number' : 'text'} min={d.type === 'number' ? 0 : undefined}
                  value={setVals[d.key] ?? ''} disabled={!canEdit} onChange={(e) => setSetVals({ ...setVals, [d.key]: e.target.value })}
                />
                <span className="hint">{d.description}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="mt-3">
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} Сохранить «Досье» и пересчитать рейтинг
          </button>
        </div>
      )}
    </form>
  );
}
