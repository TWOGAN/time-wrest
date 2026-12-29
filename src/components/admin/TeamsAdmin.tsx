'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Edit3, ImageUp, Loader2, Save, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminTeamRow {
  id: number; name: string; city: string | null; description: string | null; logoUrl: string | null; status: string;
  captainName: string | null; rosterCount: number; points: number; rank: number | null;
}

export function TeamsAdmin({ rows }: { rows: AdminTeamRow[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminTeamRow | null>(null);
  const [form, setForm] = useState({ name: '', city: '', description: '', logoUrl: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [modalErr, setModalErr] = useState('');

  function openEdit(t: AdminTeamRow) {
    setEditing(t);
    setForm({ name: t.name, city: t.city ?? '', description: t.description ?? '', logoUrl: t.logoUrl ?? '' });
    setModalErr('');
  }

  async function uploadLogo(file: File) {
    setBusy('logo');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', 'teams');
    const res = await apiCall('/api/admin/upload', 'POST', fd);
    setBusy(null);
    if (!res.ok) { setModalErr(res.error); return; }
    setForm((f) => ({ ...f, logoUrl: String(res.data.url ?? '') }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy('save');
    setModalErr('');
    const res = await apiCall(`/api/admin/teams/${editing.id}`, 'PATCH', { name: form.name, city: form.city || null, description: form.description || null, logoUrl: form.logoUrl || null });
    setBusy(null);
    if (!res.ok) { setModalErr(res.error); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Команда сохранена.') });
    setEditing(null);
    router.refresh();
  }

  async function disband(t: AdminTeamRow) {
    if (!window.confirm(`Расформировать команду «${t.name}»? Игроки будут исключены, записи в режимы отменены. История матчей сохранится.`)) return;
    setBusy(`dis-${t.id}`);
    const res = await apiCall(`/api/admin/teams/${t.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Команда расформирована.') });
    router.refresh();
  }

  return (
    <div>
      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'} mb-2`} role="status"><span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Команда</th><th>Город</th><th>Капитан</th><th className="num">Состав</th><th className="num">Очки</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} style={t.status !== 'active' ? { opacity: 0.6 } : undefined}>
                <td>
                  <Link href={`/teams/${t.id}`} className="cell-team">
                    {t.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.logoUrl} alt="" width={28} height={31} loading="lazy" />
                    ) : <span style={{ width: 28 }} />}
                    {t.name}
                  </Link>
                </td>
                <td>{t.city ?? '—'}</td>
                <td>{t.captainName ?? '—'}</td>
                <td className="num">{t.rosterCount}/8</td>
                <td className="num strong">{t.points}{t.rank ? ` (#${t.rank})` : ''}</td>
                <td><span className={cn('tag', t.status === 'active' ? 'tag--green' : 'tag--dim')}>{t.status === 'active' ? 'Активна' : 'Расформирована'}</span></td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(t)}><Edit3 size={13} aria-hidden="true" /> Изменить</button>
                    {t.status === 'active' && (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => disband(t)} disabled={busy === `dis-${t.id}`}>
                        {busy === `dis-${t.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Расформировать
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditing(null); }}>
          <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="team-edit-title">
            <button type="button" className="modal__close" onClick={() => setEditing(null)} aria-label="Закрыть"><X size={18} aria-hidden="true" /></button>
            <div className="eyebrow">Редактирование команды</div>
            <h2 id="team-edit-title" className="modal__title" style={{ marginTop: 6 }}>{editing.name}</h2>
            {modalErr && <div className="alert alert--error mb-2" role="alert"><span>{modalErr}</span></div>}
            <form onSubmit={save}>
              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="at-name">Название</label>
                  <input id="at-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={40} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="at-city">Город</label>
                  <input id="at-city" className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={60} />
                </div>
                <div className="field span-2">
                  <label className="label" htmlFor="at-desc">Описание</label>
                  <textarea id="at-desc" className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={600} />
                </div>
                <div className="field span-2">
                  <label className="label" htmlFor="at-logo">Логотип (URL или загрузка)</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input id="at-logo" className="input" style={{ flex: '1 1 220px' }} value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} placeholder="/media/teams/storm.svg или https://…" />
                    <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                      {busy === 'logo' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <ImageUp size={14} aria-hidden="true" />} Загрузить
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = ''; }} />
                    </label>
                  </div>
                  <span className="hint">Логотип также может загрузить капитан команды в своём кабинете. JPG/PNG/WebP/GIF до 2 МБ.</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
                <button type="submit" className="btn btn-primary" disabled={busy === 'save'}>{busy === 'save' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Сохранить</button>
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Отмена</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
