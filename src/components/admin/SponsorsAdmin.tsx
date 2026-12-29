'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, CheckCircle2, Clock, Edit3, ImageUp, Loader2, Plus, Save, Trash2, X, Handshake, FileText,
} from 'lucide-react';
import { APP_STATUS_LABELS, SPONSOR_STATUS_LABELS, cn, formatDate, formatMoney, fromLocalInput, toDateInput } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminApplication {
  id: number; applicantName: string; company: string | null; contactEmail: string; contactPhone: string | null;
  targetType: 'team' | 'player'; targetTeamId: number | null; targetPlayerId: number | null; targetName: string | null;
  amount: number; durationMonths: number; message: string | null; status: string; adminNotes: string | null; createdAt: string;
}
export interface AdminSponsor {
  id: number; name: string; kind: 'company' | 'person'; entityType: 'team' | 'player'; teamId: number | null; playerId: number | null;
  entityName: string | null; logoUrl: string | null; amount: number; startsAt: string; endsAt: string; status: string; notes: string | null; isActiveNow: boolean;
}
interface Props {
  applications: AdminApplication[];
  sponsors: AdminSponsor[];
  teams: Array<{ id: number; name: string }>;
  players: Array<{ id: number; name: string; teamName: string | null }>;
  limits: { teamMin: number; playerMin: number; maxMonths: number; symbol: string };
}

interface SponsorDraft {
  id?: number; name: string; kind: 'company' | 'person'; entityType: 'team' | 'player'; teamId: string; playerId: string;
  amount: string; startsAt: string; endsAt: string; status: 'active' | 'completed' | 'hidden'; notes: string; logoUrl: string;
}

const APP_TAG: Record<string, string> = { new: 'tag--blue', negotiating: 'tag--amber', active: 'tag--green', completed: 'tag--dim', rejected: 'tag--burgundy' };

export function SponsorsAdmin({ applications, sponsors, teams, players, limits }: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [draft, setDraft] = useState<SponsorDraft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [appForms, setAppForms] = useState<Record<number, { status: string; notes: string }>>(() => Object.fromEntries(applications.map((a) => [a.id, { status: a.status, notes: a.adminNotes ?? '' }])));
  const [appFilter, setAppFilter] = useState('all');

  const notify = (type: 'success' | 'error', text: string) => setMsg({ type, text });
  const shownApps = appFilter === 'all' ? applications : applications.filter((a) => a.status === appFilter);

  async function saveApp(a: AdminApplication) {
    const f = appForms[a.id] ?? { status: a.status, notes: '' };
    setBusy(`app-${a.id}`);
    const res = await apiCall(`/api/admin/sponsors/applications/${a.id}`, 'PATCH', { status: f.status, adminNotes: f.notes || null });
    setBusy(null);
    if (!res.ok) { notify('error', res.error); return; }
    notify('success', `Заявка №${a.id}: ${res.data.message ?? 'статус обновлён.'}`);
    router.refresh();
  }

  function draftFromApp(a: AdminApplication) {
    const today = new Date();
    const end = new Date(today.getTime());
    end.setUTCMonth(end.getUTCMonth() + a.durationMonths);
    setDraft({
      name: a.company || a.applicantName, kind: a.company ? 'company' : 'person', entityType: a.targetType,
      teamId: a.targetTeamId ? String(a.targetTeamId) : '', playerId: a.targetPlayerId ? String(a.targetPlayerId) : '',
      amount: String(a.amount), startsAt: toDateInput(today.toISOString()), endsAt: toDateInput(end.toISOString()),
      status: 'active', notes: `Создан по заявке №${a.id}. ${a.adminNotes ?? ''}`.trim(), logoUrl: '',
    });
  }

  function draftFromSponsor(s: AdminSponsor) {
    setDraft({
      id: s.id, name: s.name, kind: s.kind, entityType: s.entityType, teamId: s.teamId ? String(s.teamId) : '', playerId: s.playerId ? String(s.playerId) : '',
      amount: String(s.amount), startsAt: toDateInput(s.startsAt), endsAt: toDateInput(s.endsAt),
      status: s.status as SponsorDraft['status'], notes: s.notes ?? '', logoUrl: s.logoUrl ?? '',
    });
  }

  async function deleteSponsor(s: AdminSponsor) {
    if (!window.confirm(`Удалить спонсора «${s.name}»? Логотип исчезнет со страниц команды/игрока.`)) return;
    setBusy(`del-${s.id}`);
    const res = await apiCall(`/api/admin/sponsors/${s.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { notify('error', res.error); return; }
    notify('success', String(res.data.message ?? 'Спонсор удалён.'));
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'}`} role="status">{msg.type === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}<span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}

      {/* Заявки */}
      <div className="admin-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="admin-card__title" style={{ marginBottom: 0 }}><FileText size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Заявки на спонсорство <span className="tag tag--silver">{applications.length}</span></div>
          <div className="pill-group">
            {[['all', 'Все'], ['new', 'Новые'], ['negotiating', 'Переговоры'], ['active', 'Активные'], ['completed', 'Завершённые'], ['rejected', 'Отклонённые']].map(([v, l]) => (
              <button key={v} type="button" className={cn('pill', appFilter === v && 'pill--active')} onClick={() => setAppFilter(v)}>{l}</button>
            ))}
          </div>
        </div>
        <p className="small muted" style={{ marginBottom: 10 }}>
          Минимальные суммы: игрок — {formatMoney(limits.playerMin, limits.symbol)}, команда — {formatMoney(limits.teamMin, limits.symbol)}; срок — от 1 до {limits.maxMonths} месяцев.
          Статусы: новая → в переговорах → активна → завершена (или отклонена). Из активной заявки удобно сразу создать спонсора с логотипом.
        </p>
        {shownApps.length === 0 ? (
          <div className="empty-state"><b>Заявок нет</b><span>Когда спонсор заполнит форму на сайте, заявка появится здесь.</span></div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {shownApps.map((a) => {
              const f = appForms[a.id] ?? { status: a.status, notes: a.adminNotes ?? '' };
              return (
                <div key={a.id} className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong style={{ color: 'var(--silver-50)', fontSize: '1rem' }}>№{a.id} · {a.applicantName}</strong>
                        <span className={cn('tag', APP_TAG[a.status] ?? 'tag--dim')}><Clock size={11} aria-hidden="true" /> {APP_STATUS_LABELS[a.status] ?? a.status}</span>
                        <span className="tag tag--blue">{a.targetType === 'team' ? 'Команда' : 'Игрок'}: {a.targetName ?? '—'}</span>
                      </div>
                      <div className="small muted" style={{ marginTop: 4 }}>
                        {formatMoney(a.amount, limits.symbol)} · срок {a.durationMonths} мес. · {a.contactEmail}{a.contactPhone ? ` · ${a.contactPhone}` : ''} · {formatDate(a.createdAt)}
                      </div>
                      {a.company && <div className="tiny dim">Компания: {a.company}</div>}
                      {a.message && <p className="small muted" style={{ marginTop: 6 }}>«{a.message}»</p>}
                    </div>
                    {(a.status === 'new' || a.status === 'negotiating') && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => draftFromApp(a)}><Plus size={14} aria-hidden="true" /> Создать спонсора из заявки</button>
                    )}
                  </div>
                  <div className="form-grid" style={{ marginTop: 10, alignItems: 'end', gridTemplateColumns: '160px minmax(0, 1fr) auto' }}>
                    <div className="field">
                      <label className="label" htmlFor={`app-status-${a.id}`}>Статус заявки</label>
                      <select id={`app-status-${a.id}`} className="select" value={f.status} onChange={(e) => setAppForms({ ...appForms, [a.id]: { ...f, status: e.target.value } })}>
                        {Object.entries(APP_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`app-notes-${a.id}`}>Заметка администратора</label>
                      <input id={`app-notes-${a.id}`} className="input" value={f.notes} onChange={(e) => setAppForms({ ...appForms, [a.id]: { ...f, notes: e.target.value } })} placeholder="Итоги созвона, договорённости…" maxLength={1000} />
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => saveApp(a)} disabled={busy === `app-${a.id}`}>
                      {busy === `app-${a.id}` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />} Обновить
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Спонсоры */}
      <div className="admin-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="admin-card__title" style={{ marginBottom: 0 }}><Handshake size={17} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Спонсоры <span className="tag tag--silver">{sponsors.length}</span></div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDraft({ name: '', kind: 'company', entityType: 'team', teamId: '', playerId: '', amount: '', startsAt: toDateInput(new Date().toISOString()), endsAt: toDateInput(new Date(Date.now() + 90 * 86400000).toISOString()), status: 'active', notes: '', logoUrl: '' })}>
            <Plus size={14} aria-hidden="true" /> Добавить спонсора
          </button>
        </div>
        <p className="small muted" style={{ marginBottom: 10 }}>Логотип показывается на странице команды или игрока и в блоке «Наши спонсоры» только пока статус «Активен» и текущая дата входит в период договора. По окончании срока статус автоматически становится «Завершён».</p>
        {sponsors.length === 0 ? (
          <div className="empty-state"><b>Спонсоров пока нет</b><span>Создайте первого спонсора из заявки или вручную.</span></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Спонсор</th><th>Объект</th><th>Сумма</th><th>Период</th><th>Статус</th><th>Действия</th></tr></thead>
              <tbody>
                {sponsors.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        {s.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.logoUrl} alt="" width={72} height={26} style={{ objectFit: 'contain', background: 'rgba(255,255,255,.04)', padding: 2, flex: 'none' }} />
                        ) : null}
                        <span>
                          <span className="strong">{s.name}</span>
                          <span className="tiny dim" style={{ display: 'block' }}>{s.kind === 'company' ? 'Компания' : 'Частное лицо'}</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      {s.entityType === 'team' && s.teamId ? <Link href={`/teams/${s.teamId}`} style={{ color: 'var(--silver-100)' }}>Команда «{s.entityName ?? '—'}»</Link>
                        : s.entityType === 'player' && s.playerId ? <Link href={`/players/${s.playerId}`} style={{ color: 'var(--silver-100)' }}>Игрок {s.entityName ?? '—'}</Link> : '—'}
                    </td>
                    <td className="strong nowrap">{formatMoney(s.amount, limits.symbol)}</td>
                    <td className="small nowrap">{formatDate(s.startsAt)} — {formatDate(s.endsAt)}</td>
                    <td>
                      <span className={cn('tag', s.isActiveNow ? 'tag--green' : s.status === 'hidden' ? 'tag--dim' : 'tag--amber')}>
                        {s.isActiveNow ? 'Активен сейчас' : (SPONSOR_STATUS_LABELS[s.status] ?? s.status)}{s.status === 'active' && !s.isActiveNow ? ' (вне срока)' : ''}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => draftFromSponsor(s)}><Edit3 size={13} aria-hidden="true" /> Изменить</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteSponsor(s)} disabled={busy === `del-${s.id}`}>
                          {busy === `del-${s.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {draft && (
        <SponsorModal
          draft={draft}
          teams={teams}
          players={players}
          limits={limits}
          onClose={() => setDraft(null)}
          onSaved={(text) => { setDraft(null); notify('success', text); router.refresh(); }}
        />
      )}
    </div>
  );
}

function SponsorModal({ draft, teams, players, limits, onClose, onSaved }: {
  draft: SponsorDraft; teams: Array<{ id: number; name: string }>; players: Array<{ id: number; name: string; teamName: string | null }>;
  limits: Props['limits']; onClose: () => void; onSaved: (text: string) => void;
}) {
  const [f, setF] = useState(draft);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const isEdit = !!draft.id;

  async function upload(file: File) {
    setBusy('logo');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', 'sponsors');
    const res = await apiCall('/api/admin/upload', 'POST', fd);
    setBusy(null);
    if (!res.ok) { setErr(res.error); return; }
    setF((p) => ({ ...p, logoUrl: String(res.data.url ?? '') }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy('save');
    const payload = {
      name: f.name, kind: f.kind, entityType: f.entityType,
      teamId: f.entityType === 'team' && f.teamId ? Number(f.teamId) : null,
      playerId: f.entityType === 'player' && f.playerId ? Number(f.playerId) : null,
      logoUrl: f.logoUrl || null, amount: Number(f.amount),
      startsAt: fromLocalInput(`${f.startsAt}T00:00`), endsAt: fromLocalInput(`${f.endsAt}T23:59`),
      status: f.status, notes: f.notes || null,
    };
    const res = isEdit ? await apiCall(`/api/admin/sponsors/${draft.id}`, 'PATCH', payload) : await apiCall('/api/admin/sponsors', 'POST', payload);
    setBusy(null);
    if (!res.ok) { setErr(res.fields.name || res.fields.amount || res.error); return; }
    onSaved(String(res.data.message ?? 'Спонсор сохранён.'));
  }

  const min = f.entityType === 'team' ? limits.teamMin : limits.playerMin;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="sp-modal-title">
        <button type="button" className="modal__close" onClick={onClose} aria-label="Закрыть"><X size={18} aria-hidden="true" /></button>
        <div className="eyebrow">Спонсорский договор</div>
        <h2 id="sp-modal-title" className="modal__title" style={{ marginTop: 6 }}>{isEdit ? `Спонсор «${draft.name}»` : 'Новый спонсор'}</h2>
        {err && <div className="alert alert--error mb-2" role="alert"><span>{err}</span></div>}
        <form onSubmit={save}>
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="spm-name">Имя / название <span className="req">*</span></label>
              <input id="spm-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} maxLength={120} />
            </div>
            <div className="field">
              <label className="label" htmlFor="spm-kind">Тип спонсора</label>
              <select id="spm-kind" className="select" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as SponsorDraft['kind'] })}>
                <option value="company">Компания (логотип)</option>
                <option value="person">Частное лицо (фото/логотип)</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="spm-etype">Объект спонсорства</label>
              <select id="spm-etype" className="select" value={f.entityType} onChange={(e) => setF({ ...f, entityType: e.target.value as SponsorDraft['entityType'] })}>
                <option value="team">Команда</option>
                <option value="player">Игрок</option>
              </select>
            </div>
            {f.entityType === 'team' ? (
              <div className="field">
                <label className="label" htmlFor="spm-team">Команда <span className="req">*</span></label>
                <select id="spm-team" className="select" value={f.teamId} onChange={(e) => setF({ ...f, teamId: e.target.value })} required>
                  <option value="">— выберите —</option>
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            ) : (
              <div className="field">
                <label className="label" htmlFor="spm-player">Игрок <span className="req">*</span></label>
                <select id="spm-player" className="select" value={f.playerId} onChange={(e) => setF({ ...f, playerId: e.target.value })} required>
                  <option value="">— выберите —</option>
                  {players.map((p) => <option key={p.id} value={p.id}>{p.name}{p.teamName ? ` · ${p.teamName}` : ''}</option>)}
                </select>
              </div>
            )}
            <div className="field">
              <label className="label" htmlFor="spm-amount">Сумма, {limits.symbol} <span className="req">*</span></label>
              <input id="spm-amount" className="input" type="number" min={0} step={1000} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required />
              <span className="hint">Минимум по ТЗ: {formatMoney(min, limits.symbol)}. Введите сумму по договору.</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="spm-status">Статус</label>
              <select id="spm-status" className="select" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as SponsorDraft['status'] })}>
                <option value="active">Активен (показывать в период договора)</option>
                <option value="completed">Завершён</option>
                <option value="hidden">Скрыт</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="spm-start">Начало <span className="req">*</span></label>
              <input id="spm-start" className="input" type="date" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} required />
            </div>
            <div className="field">
              <label className="label" htmlFor="spm-end">Окончание <span className="req">*</span></label>
              <input id="spm-end" className="input" type="date" value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} required />
              <span className="hint">После этой даты логотип скроется автоматически.</span>
            </div>
            <div className="field span-2">
              <label className="label" htmlFor="spm-logo">Логотип / фото спонсора</label>
              <div className="flex flex-wrap items-center gap-2">
                {f.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.logoUrl} alt="Логотип спонсора" width={120} height={44} style={{ objectFit: 'contain', background: 'rgba(255,255,255,.05)', border: '1px solid var(--border)', padding: 4 }} />
                ) : null}
                <input className="input" style={{ flex: '1 1 200px' }} value={f.logoUrl} onChange={(e) => setF({ ...f, logoUrl: e.target.value })} placeholder="/uploads/sponsors/… или https://…" />
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                  {busy === 'logo' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <ImageUp size={14} aria-hidden="true" />} Загрузить
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }} />
                </label>
                {f.logoUrl && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setF({ ...f, logoUrl: '' })}>Убрать</button>}
              </div>
              <span className="hint">Лучше всего на тёмном фоне смотрятся горизонтальные логотипы (PNG/WebP). Допустимы JPG, PNG, WebP и GIF до 2 МБ; SVG запрещён из соображений безопасности.</span>
            </div>
            <div className="field span-2">
              <label className="label" htmlFor="spm-notes">Заметки</label>
              <textarea id="spm-notes" className="textarea" style={{ minHeight: 64 }} maxLength={500} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
            <button type="submit" className="btn btn-primary" disabled={busy === 'save'}>{busy === 'save' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Сохранить спонсора</button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Отмена</button>
          </div>
        </form>
      </div>
    </div>
  );
}
