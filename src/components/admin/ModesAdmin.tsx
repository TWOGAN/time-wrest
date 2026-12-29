'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Plus, Save, Trophy } from 'lucide-react';
import { cn, formatDateTime, fromLocalInput, monthName, toLocalInput, TOURNAMENT_STATUS_LABELS } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminMode {
  id: number; slug: string; name: string; tagline: string; description: string; schedule: string;
  slotLimit: number; registrationDeadline: string | null; prizeInfo: string; isActive: boolean;
}
export interface AdminTournament {
  id: number; seasonId: number; seasonName: string; title: string; month: string; description: string;
  registrationDeadline: string; slotLimit: number; status: string; prizeInfo: string;
  registeredTeams: Array<{ teamId: number; teamName: string; registrationId: number; status: string }>;
  results: Array<{ place: number; teamId: number; teamName: string }>;
}
interface Props {
  modes: AdminMode[];
  tournaments: AdminTournament[];
  seasons: Array<{ id: number; name: string; status: string }>;
  currentSeasonId: number;
}

const STATUS_TAG: Record<string, string> = { registration: 'tag--green', upcoming: 'tag--blue', ongoing: 'tag--blue', completed: 'tag--amber', cancelled: 'tag--dim' };

export function ModesAdmin({ modes, tournaments, seasons, currentSeasonId }: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const notify = (type: 'success' | 'error', text: string) => setMsg({ type, text });

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'}`} role="status">{msg.type === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}<span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}

      <div className="admin-card">
        <div className="admin-card__title">Описания и параметры режимов</div>
        <p className="small muted" style={{ marginBottom: 10 }}>Лимит слотов, дедлайн записи (для «Игры» и «Рейтингового»), расписание и описание. Для режима «Турнир» дедлайн и слоты задаются в каждом турнире отдельно.</p>
        <div style={{ display: 'grid', gap: 10 }}>
          {modes.map((m) => <ModeForm key={m.id} mode={m} onDone={(type, text) => { notify(type, text); router.refresh(); }} />)}
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-card__title"><Plus size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Создать месячный турнир</div>
        <CreateTournament seasons={seasons} currentSeasonId={currentSeasonId} onDone={(type, text) => { notify(type, text); router.refresh(); }} />
      </div>

      <div className="admin-card">
        <div className="admin-card__title"><Trophy size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Турниры <span className="tag tag--silver">{tournaments.length}</span></div>
        {tournaments.length === 0 ? (
          <div className="empty-state"><b>Турниров пока нет</b><span>Создайте первый месячный турнир — капитаны смогут записывать команды.</span></div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {tournaments.map((t) => <TournamentCard key={t.id} t={t} onDone={(type, text) => { notify(type, text); router.refresh(); }} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function ModeForm({ mode, onDone }: { mode: AdminMode; onDone: (type: 'success' | 'error', text: string) => void }) {
  const [form, setForm] = useState({
    name: mode.name, tagline: mode.tagline, description: mode.description, schedule: mode.schedule,
    slotLimit: String(mode.slotLimit), registrationDeadline: mode.registrationDeadline ? toLocalInput(mode.registrationDeadline) : '',
    prizeInfo: mode.prizeInfo, isActive: mode.isActive,
  });
  const [busy, setBusy] = useState(false);
  const isTournament = mode.slug === 'tournament';

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const payload: Record<string, unknown> = {
      name: form.name, tagline: form.tagline || null, description: form.description, schedule: form.schedule || null,
      slotLimit: Number(form.slotLimit), prizeInfo: form.prizeInfo || null, isActive: form.isActive,
    };
    if (!isTournament) payload.registrationDeadline = form.registrationDeadline ? fromLocalInput(form.registrationDeadline) : null;
    const res = await apiCall(`/api/admin/modes/${mode.id}`, 'PATCH', payload);
    setBusy(false);
    onDone(res.ok ? 'success' : 'error', res.ok ? String(res.data.message ?? 'Сохранено.') : res.error);
  }

  return (
    <details className="card card--graphite" style={{ padding: '0.8rem 1rem' }}>
      <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ color: 'var(--silver-50)' }}>{mode.name}</strong>
        <span className="tiny dim">/{mode.slug}</span>
        <span className="tag tag--silver" style={{ marginLeft: 'auto' }}>{mode.slotLimit} слотов</span>
        {!mode.isActive && <span className="tag tag--dim">Выключен</span>}
      </summary>
      <form onSubmit={save} style={{ marginTop: 12 }}>
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor={`m-name-${mode.id}`}>Название</label>
            <input id={`m-name-${mode.id}`} className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={40} />
          </div>
          <div className="field">
            <label className="label" htmlFor={`m-tag-${mode.id}`}>Слоган</label>
            <input id={`m-tag-${mode.id}`} className="input" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} maxLength={120} />
          </div>
          <div className="field span-2">
            <label className="label" htmlFor={`m-desc-${mode.id}`}>Описание</label>
            <textarea id={`m-desc-${mode.id}`} className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required minLength={10} maxLength={2000} />
          </div>
          <div className="field">
            <label className="label" htmlFor={`m-sched-${mode.id}`}>Расписание</label>
            <input id={`m-sched-${mode.id}`} className="input" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} maxLength={200} />
          </div>
          <div className="field">
            <label className="label" htmlFor={`m-slots-${mode.id}`}>Лимит слотов (команд)</label>
            <input id={`m-slots-${mode.id}`} className="input" type="number" min={2} max={64} value={form.slotLimit} onChange={(e) => setForm({ ...form, slotLimit: e.target.value })} required />
          </div>
          {!isTournament && (
            <div className="field">
              <label className="label" htmlFor={`m-deadline-${mode.id}`}>Дедлайн записи (МСК)</label>
              <input id={`m-deadline-${mode.id}`} className="input" type="datetime-local" value={form.registrationDeadline} onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })} />
              <span className="hint">После этой даты капитаны не смогут записать команду. Очистите поле, чтобы закрыть запись.</span>
            </div>
          )}
          <div className="field">
            <label className="label" htmlFor={`m-prize-${mode.id}`}>Начисление / призовой фонд (кратко)</label>
            <input id={`m-prize-${mode.id}`} className="input" value={form.prizeInfo} onChange={(e) => setForm({ ...form, prizeInfo: e.target.value })} maxLength={400} />
          </div>
          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="checkbox-row">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <span>Режим активен и виден на сайте</span>
            </label>
          </div>
        </div>
        <button type="submit" className="btn btn-primary btn-sm" style={{ marginTop: 12 }} disabled={busy}>{busy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />} Сохранить режим</button>
      </form>
    </details>
  );
}

function CreateTournament({ seasons, currentSeasonId, onDone }: { seasons: Array<{ id: number; name: string; status: string }>; currentSeasonId: number; onDone: (type: 'success' | 'error', text: string) => void }) {
  const [form, setForm] = useState({
    seasonId: String(currentSeasonId), title: '', month: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 7),
    description: '', registrationDeadline: '', slotLimit: '8', status: 'registration', prizeInfo: '1 место: +100 команде, +10 игрокам и трофей · 2 место: +60 / +6 · 3 место: +30 / +3',
  });
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.registrationDeadline) { onDone('error', 'Укажите дедлайн записи на турнир.'); return; }
    setBusy(true);
    const res = await apiCall('/api/admin/tournaments', 'POST', {
      seasonId: Number(form.seasonId), title: form.title, month: form.month, description: form.description || null,
      registrationDeadline: fromLocalInput(form.registrationDeadline), slotLimit: Number(form.slotLimit), status: form.status,
      prizeInfo: form.prizeInfo || null,
    });
    setBusy(false);
    if (!res.ok) { onDone('error', res.error); return; }
    onDone('success', String(res.data.message ?? 'Турнир создан.'));
    setForm({ ...form, title: '', description: '', registrationDeadline: '' });
  }

  return (
    <form onSubmit={submit} className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', alignItems: 'end' }}>
      <div className="field">
        <label className="label" htmlFor="nt-season">Сезон</label>
        <select id="nt-season" className="select" value={form.seasonId} onChange={(e) => setForm({ ...form, seasonId: e.target.value })}>
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}{s.status === 'archived' ? ' (архив)' : ''}</option>)}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor="nt-title">Название</label>
        <input id="nt-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} maxLength={100} placeholder="Кубок февраля" />
      </div>
      <div className="field">
        <label className="label" htmlFor="nt-month">Месяц</label>
        <input id="nt-month" className="input" type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} required />
      </div>
      <div className="field">
        <label className="label" htmlFor="nt-deadline">Дедлайн записи (МСК)</label>
        <input id="nt-deadline" className="input" type="datetime-local" value={form.registrationDeadline} onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })} required />
      </div>
      <div className="field">
        <label className="label" htmlFor="nt-slots">Слоты</label>
        <input id="nt-slots" className="input" type="number" min={2} max={64} value={form.slotLimit} onChange={(e) => setForm({ ...form, slotLimit: e.target.value })} required />
      </div>
      <div className="field">
        <label className="label" htmlFor="nt-status">Статус</label>
        <select id="nt-status" className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="registration">Запись открыта</option>
          <option value="upcoming">Скоро</option>
          <option value="ongoing">Идёт</option>
          <option value="completed">Завершён</option>
          <option value="cancelled">Отменён</option>
        </select>
      </div>
      <div className="field" style={{ gridColumn: '1 / -1' }}>
        <label className="label" htmlFor="nt-desc">Описание</label>
        <input id="nt-desc" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={1000} placeholder="Формат, время, особенности турнира" />
      </div>
      <div className="field" style={{ gridColumn: '1 / -1' }}>
        <label className="label" htmlFor="nt-prize">Призовой фонд / начисление</label>
        <input id="nt-prize" className="input" value={form.prizeInfo} onChange={(e) => setForm({ ...form, prizeInfo: e.target.value })} maxLength={400} />
      </div>
      <div>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />} Создать турнир</button>
      </div>
    </form>
  );
}

function TournamentCard({ t, onDone }: { t: AdminTournament; onDone: (type: 'success' | 'error', text: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [p1, setP1] = useState<string>(String(t.results.find((r) => r.place === 1)?.teamId ?? ''));
  const [p2, setP2] = useState<string>(String(t.results.find((r) => r.place === 2)?.teamId ?? ''));
  const [p3, setP3] = useState<string>(String(t.results.find((r) => r.place === 3)?.teamId ?? ''));
  const [finalizing, setFinalizing] = useState(false);
  const teams = t.registeredTeams;

  async function changeStatus(status: string) {
    setBusy('status');
    const res = await apiCall(`/api/admin/tournaments/${t.id}`, 'PATCH', { status });
    setBusy(null);
    onDone(res.ok ? 'success' : 'error', res.ok ? String(res.data.message ?? 'Статус обновлён.') : res.error);
  }

  async function finalize() {
    const results: Array<{ place: number; teamId: number }> = [];
    if (p1) results.push({ place: 1, teamId: Number(p1) });
    if (p2) results.push({ place: 2, teamId: Number(p2) });
    if (p3) results.push({ place: 3, teamId: Number(p3) });
    if (results.length === 0) { onDone('error', 'Выберите хотя бы победителя (1 место).'); return; }
    const ids = results.map((r) => r.teamId);
    if (new Set(ids).size !== ids.length) { onDone('error', 'Одна и та же команда не может занимать два места.'); return; }
    const had = t.status === 'completed';
    if (!window.confirm(had ? 'Перезаписать итоги турнира и пересчитать очки/трофеи?' : 'Завершить турнир, начислить бонусные очки и трофеи? Рейтинг будет пересчитан.')) return;
    setBusy('finalize');
    const res = await apiCall(`/api/admin/tournaments/${t.id}/finalize`, 'POST', { results });
    setBusy(null);
    if (!res.ok) { onDone('error', res.error); return; }
    setFinalizing(false);
    onDone('success', String(res.data.message ?? 'Итоги внесены.'));
  }

  return (
    <div className="card card--graphite card-pad" style={{ padding: '1rem' }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <strong className="display" style={{ fontSize: '1.3rem', color: 'var(--silver-50)' }}>{t.title}</strong>
            <span className={cn('tag', STATUS_TAG[t.status] ?? 'tag--dim')}>{TOURNAMENT_STATUS_LABELS[t.status] ?? t.status}</span>
            <span className="tag tag--silver">{monthName(t.month)}</span>
            <span className="tag">{t.seasonName}</span>
          </div>
          <div className="small muted" style={{ marginTop: 4 }}>Дедлайн записи: {formatDateTime(t.registrationDeadline)} · слотов: {t.registeredTeams.length}/{t.slotLimit}</div>
          {t.description && <p className="small muted" style={{ marginTop: 4 }}>{t.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="label" htmlFor={`tr-status-${t.id}`} style={{ margin: 0 }}>Статус:</label>
          <select id={`tr-status-${t.id}`} className="select" style={{ width: 'auto', padding: '0.4rem 2rem 0.4rem 0.6rem', fontSize: '0.82rem' }} value={t.status} disabled={busy === 'status'} onChange={(e) => changeStatus(e.target.value)}>
            <option value="registration">Запись открыта</option>
            <option value="upcoming">Скоро</option>
            <option value="ongoing">Идёт</option>
            <option value="completed">Завершён</option>
            <option value="cancelled">Отменён</option>
          </select>
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div className="label mb-1">Записанные команды</div>
        {teams.length === 0 ? <span className="tiny muted">Пока никто не записался.</span> : (
          <div className="flex flex-wrap gap-1">
            {teams.map((r) => <span key={r.registrationId} className="tag tag--blue">{r.teamName}{r.status === 'waitlist' ? ' (лист ожидания)' : ''}</span>)}
          </div>
        )}
      </div>

      {t.results.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="label mb-1">Внесённые итоги</div>
          <div className="flex flex-wrap gap-2">
            {t.results.map((r) => <span key={r.place} className={cn('tag', r.place === 1 ? 'tag--amber' : r.place === 2 ? 'tag--silver' : 'tag--burgundy')}>{r.place} место · {r.teamName}</span>)}
          </div>
        </div>
      )}

      {teams.length >= 2 && t.status !== 'cancelled' && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          {!finalizing ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setFinalizing(true)}><Trophy size={14} aria-hidden="true" /> {t.status === 'completed' ? 'Пересчитать итоги турнира' : 'Внести итоги и завершить турнир'}</button>
          ) : (
            <div>
              <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                <div className="field">
                  <label className="label" htmlFor={`tr-p1-${t.id}`}>1 место (чемпион) <span className="req">*</span></label>
                  <select id={`tr-p1-${t.id}`} className="select" value={p1} onChange={(e) => setP1(e.target.value)}>
                    <option value="">— не выбрано —</option>
                    {teams.map((r) => <option key={r.teamId} value={r.teamId}>{r.teamName}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor={`tr-p2-${t.id}`}>2 место</label>
                  <select id={`tr-p2-${t.id}`} className="select" value={p2} onChange={(e) => setP2(e.target.value)}>
                    <option value="">— не выбрано —</option>
                    {teams.filter((r) => String(r.teamId) !== p1).map((r) => <option key={r.teamId} value={r.teamId}>{r.teamName}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor={`tr-p3-${t.id}`}>3 место</label>
                  <select id={`tr-p3-${t.id}`} className="select" value={p3} onChange={(e) => setP3(e.target.value)}>
                    <option value="">— не выбрано —</option>
                    {teams.filter((r) => String(r.teamId) !== p1 && String(r.teamId) !== p2).map((r) => <option key={r.teamId} value={r.teamId}>{r.teamName}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2" style={{ marginTop: 10 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={finalize} disabled={busy === 'finalize' || !p1}>
                  {busy === 'finalize' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Trophy size={14} aria-hidden="true" />} {t.status === 'completed' ? 'Перезаписать итоги и пересчитать' : 'Завершить турнир и начислить очки'}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFinalizing(false)}>Отмена</button>
              </div>
              <p className="hint" style={{ marginTop: 8 }}>Бонусы и трофеи начисляются по коэффициентам «Досье»: призёры получают очки за 1–3 места, чемпион — дополнительно трофей. Состав команд фиксируется на текущий момент; повторный расчёт перезаписывает прошлые итоги.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
