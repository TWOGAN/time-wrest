'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Edit3, Loader2, Save, Search, UserMinus, X } from 'lucide-react';
import { POSITIONS, POSITION_SHORT } from '@/lib/format';
import { Avatar } from '@/components/Avatar';
import { apiCall } from '@/components/account/shared';

export interface AdminPlayerRow {
  id: number; name: string; position: string; number: number | null; bio: string | null; avatarUrl: string | null;
  teamId: number | null; teamName: string | null; isCaptain: boolean; points: number; goals: number; assists: number; matches: number;
}

export function PlayersAdmin({ rows }: { rows: AdminPlayerRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AdminPlayerRow | null>(null);
  const [form, setForm] = useState({ displayName: '', position: 'MID', number: '', bio: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [modalErr, setModalErr] = useState('');

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(term) || (r.teamName ?? '').toLowerCase().includes(term));
  }, [rows, q]);

  function openEdit(p: AdminPlayerRow) {
    setEditing(p);
    setForm({ displayName: p.name, position: p.position, number: p.number != null ? String(p.number) : '', bio: p.bio ?? '' });
    setModalErr('');
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy('save');
    setModalErr('');
    const res = await apiCall(`/api/admin/players/${editing.id}`, 'PATCH', {
      displayName: form.displayName, position: form.position, number: form.number === '' ? null : Number(form.number), bio: form.bio || null,
    });
    setBusy(null);
    if (!res.ok) { setModalErr(res.fields.number || res.error); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Карточка игрока сохранена.') });
    setEditing(null);
    router.refresh();
  }

  async function removeFromTeam(p: AdminPlayerRow) {
    if (!p.teamId || !window.confirm(`Исключить ${p.name} из команды «${p.teamName}»? Если игрок капитан, капитанство перейдёт другому участнику.`)) return;
    setBusy(`rm-${p.id}`);
    const res = await apiCall(`/api/admin/teams/${p.teamId}/members/${p.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Игрок исключён из команды.') });
    router.refresh();
  }

  return (
    <div>
      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'} mb-2`} role="status"><span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}
      <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
        <div className="field" style={{ flex: '1 1 240px', maxWidth: 360 }}>
          <label className="label" htmlFor="ap-q">Поиск игрока или команды</label>
          <div style={{ position: 'relative' }}>
            <Search size={15} aria-hidden="true" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--silver-400)' }} />
            <input id="ap-q" className="input" style={{ paddingLeft: 34 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или команда…" />
          </div>
        </div>
        <span className="small muted">Показано: <strong style={{ color: 'var(--silver-50)' }}>{filtered.length}</strong> из {rows.length}</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Игрок</th><th>Позиция</th><th className="num">№</th><th>Команда</th><th className="num">Матчи</th><th className="num">Г</th><th className="num">А</th><th className="num">Очки</th><th>Действия</th></tr></thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/players/${p.id}`} className="cell-player">
                    <Avatar name={p.name} src={p.avatarUrl} size="xs" />
                    <span>{p.name}{p.isCaptain && <span className="tag tag--amber" style={{ marginLeft: 6, fontSize: '0.58rem', padding: '0.06rem 0.32rem' }}>К</span>}</span>
                  </Link>
                </td>
                <td>{POSITION_SHORT[p.position] ?? p.position}</td>
                <td className="num">{p.number ?? '—'}</td>
                <td>{p.teamName ? <Link href={`/teams/${p.teamId}`} style={{ color: 'var(--silver-100)' }}>{p.teamName}</Link> : <span className="dim">свободный агент</span>}</td>
                <td className="num">{p.matches}</td>
                <td className="num">{p.goals}</td>
                <td className="num">{p.assists}</td>
                <td className="num strong">{p.points}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(p)}><Edit3 size={13} aria-hidden="true" /> Изменить</button>
                    {p.teamId && (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => removeFromTeam(p)} disabled={busy === `rm-${p.id}`}>
                        {busy === `rm-${p.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <UserMinus size={13} aria-hidden="true" />} Из команды
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={9} className="dim" style={{ textAlign: 'center', padding: 24 }}>Игроки не найдены</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditing(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="player-edit-title">
            <button type="button" className="modal__close" onClick={() => setEditing(null)} aria-label="Закрыть"><X size={18} aria-hidden="true" /></button>
            <div className="eyebrow">Карточка игрока</div>
            <h2 id="player-edit-title" className="modal__title" style={{ marginTop: 6 }}>{editing.name}</h2>
            {modalErr && <div className="alert alert--error mb-2" role="alert"><span>{modalErr}</span></div>}
            <form onSubmit={save}>
              <div className="form-grid">
                <div className="field span-2">
                  <label className="label" htmlFor="ap-name">Имя и фамилия</label>
                  <input id="ap-name" className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required minLength={2} maxLength={50} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="ap-pos">Позиция</label>
                  <select id="ap-pos" className="select" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })}>
                    {Object.entries(POSITIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="ap-num">Игровой номер</label>
                  <input id="ap-num" className="input" type="number" min={0} max={99} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="0–99" />
                </div>
                <div className="field span-2">
                  <label className="label" htmlFor="ap-bio">О себе</label>
                  <textarea id="ap-bio" className="textarea" maxLength={500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
                <button type="submit" className="btn btn-primary" disabled={busy === 'save'}>{busy === 'save' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Сохранить</button>
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Отмена</button>
              </div>
              <p className="hint" style={{ marginTop: 10 }}>Статистика (голы, ассисты, очки) меняется через редактирование матчей — в «Матчах и статистике».</p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
