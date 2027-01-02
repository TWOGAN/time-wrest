'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, KeyRound, Loader2, Lock, Search, Trash2, Unlock, UserPlus } from 'lucide-react';
import { cn, formatDate, ROLE_LABELS, ADMIN_LEVEL_LABELS } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminUserRow {
  id: number; displayName: string; email: string; login: string | null; role: string; adminLevel: string | null;
  isBlocked: boolean; createdAt: string; teamName: string | null; playerId: number | null; hasPlayer: boolean;
}

export function UsersAdmin({ rows, selfId }: { rows: AdminUserRow[]; selfId: number }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pwdResult, setPwdResult] = useState<{ name: string; email: string; password: string } | null>(null);
  const [pwdCopied, setPwdCopied] = useState(false);
  const [form, setForm] = useState({ role: 'player', displayName: '', email: '', password: '', position: 'MID' });
  const [formErr, setFormErr] = useState('');

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (roleFilter !== 'all' && r.role !== roleFilter) return false;
      if (!term) return true;
      return r.displayName.toLowerCase().includes(term) || r.email.toLowerCase().includes(term) || (r.login ?? '').toLowerCase().includes(term) || (r.teamName ?? '').toLowerCase().includes(term);
    });
  }, [rows, q, roleFilter]);

  async function toggleBlock(u: AdminUserRow) {
    if (u.isBlocked) {
      if (!window.confirm(`Разблокировать пользователя «${u.displayName}»?`)) return;
    } else if (!window.confirm(`Заблокировать пользователя «${u.displayName}»? Все его сессии будут завершены.`)) return;
    setBusy(`block-${u.id}`);
    const res = await apiCall(`/api/admin/users/${u.id}`, 'PATCH', { action: u.isBlocked ? 'unblock' : 'block' });
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Готово.') });
    router.refresh();
  }

  async function resetPassword(u: AdminUserRow) {
    if (!window.confirm(`Сбросить пароль пользователя «${u.displayName}» (${u.email})? Все его сессии будут завершены, старый пароль перестанет действовать.`)) return;
    setBusy(`pwd-${u.id}`);
    const res = await apiCall(`/api/admin/users/${u.id}`, 'PATCH', { action: 'reset_password' });
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setPwdCopied(false);
    setPwdResult({ name: u.displayName, email: u.email, password: String(res.data.password ?? '') });
    setMsg({ type: 'success', text: String(res.data.message ?? 'Пароль сброшен.') });
    router.refresh();
  }

  async function copyPwd() {
    if (!pwdResult) return;
    try { await navigator.clipboard.writeText(pwdResult.password); setPwdCopied(true); } catch { /* буфер обмена недоступен — пароль можно выделить вручную */ }
  }

  async function remove(u: AdminUserRow) {
    if (!window.confirm(`Удалить пользователя «${u.displayName}» (${u.email})? Действие необратимо. Спортивная история будет обезличена.`)) return;
    setBusy(`del-${u.id}`);
    const res = await apiCall(`/api/admin/users/${u.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Пользователь удалён.') });
    router.refresh();
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    setBusy('create');
    const res = await apiCall('/api/admin/users', 'POST', {
      role: form.role, displayName: form.displayName, email: form.email, password: form.password,
      position: form.role === 'player' ? form.position : null,
    });
    setBusy(null);
    if (!res.ok) { setFormErr(res.error); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Пользователь создан.') });
    setForm({ role: 'player', displayName: '', email: '', password: '', position: 'MID' });
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'}`} role="status">{msg.type === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}<span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}

      {pwdResult && (
        <div className="alert alert--warn" role="status" data-testid="reset-password-box">
          <KeyRound size={17} aria-hidden="true" />
          <span>
            Новый пароль для <strong>{pwdResult.name}</strong> ({pwdResult.email}):{' '}
            <code data-testid="reset-password-value" style={{ padding: '2px 8px', borderRadius: 4, background: 'var(--graphite-900, #0c0d0f)', color: 'var(--accent, #ff6a1a)', fontSize: '1rem', letterSpacing: '0.04em', userSelect: 'all' }}>{pwdResult.password}</code>
            {' '}— передайте его владельцу аккаунта. Пароль показывается один раз; старый пароль и все сессии уже недействительны.
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={copyPwd}>{pwdCopied ? 'Скопировано' : 'Скопировать'}</button>
          <button type="button" className="link-like" onClick={() => setPwdResult(null)}>Скрыть</button>
        </div>
      )}

      <div className="admin-card">
        <div className="admin-card__title"><UserPlus size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Добавить пользователя</div>
        <p className="small muted" style={{ marginBottom: 10 }}>Администратор может создать аккаунт гостя или игрока вручную. Работники лиги создаются в разделе <Link href="/admin/staff" style={{ textDecoration: 'underline' }}>«Сотрудники»</Link>.</p>
        {formErr && <div className="alert alert--error mb-2" role="alert"><span>{formErr}</span></div>}
        <form onSubmit={createUser} className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', alignItems: 'end' }}>
          <div className="field">
            <label className="label" htmlFor="au-role">Роль</label>
            <select id="au-role" className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="player">Игрок</option>
              <option value="guest">Гость (болельщик)</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="au-name">Имя и фамилия</label>
            <input id="au-name" className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required minLength={2} maxLength={50} placeholder="Иван Петров" />
          </div>
          <div className="field">
            <label className="label" htmlFor="au-email">Email</label>
            <input id="au-email" className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required placeholder="user@example.com" />
          </div>
          <div className="field">
            <label className="label" htmlFor="au-pass">Пароль</label>
            <input id="au-pass" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} maxLength={72} placeholder="От 8 символов, буквы и цифры" />
          </div>
          {form.role === 'player' && (
            <div className="field">
              <label className="label" htmlFor="au-pos">Позиция</label>
              <select id="au-pos" className="select" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })}>
                <option value="GK">Вратарь</option><option value="DEF">Защитник</option><option value="MID">Полузащитник</option><option value="FWD">Нападающий</option>
              </select>
            </div>
          )}
          <div>
            <button type="submit" className="btn btn-primary" disabled={busy === 'create'}>{busy === 'create' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <UserPlus size={15} aria-hidden="true" />} Создать пользователя</button>
          </div>
        </form>
        <p className="hint" style={{ marginTop: 8 }}>Сообщите пользователю email и пароль — он сможет войти через раздел «Гость» или «Игрок» и сменить пароль в настройках.</p>
      </div>

      <div className="admin-card">
        <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
          <div className="field" style={{ flex: '1 1 220px', maxWidth: 320 }}>
            <label className="label" htmlFor="au-q">Поиск</label>
            <div style={{ position: 'relative' }}>
              <Search size={15} aria-hidden="true" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--silver-400)' }} />
              <input id="au-q" className="input" style={{ paddingLeft: 34 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя, email, логин, команда" />
            </div>
          </div>
          <div className="pill-group" role="group" aria-label="Фильтр по роли">
            {[['all', 'Все'], ['guest', 'Гости'], ['player', 'Игроки'], ['admin', 'Работники']].map(([v, l]) => (
              <button key={v} type="button" className={cn('pill', roleFilter === v && 'pill--active')} onClick={() => setRoleFilter(v)}>{l}</button>
            ))}
          </div>
          <span className="small muted">Показано: <strong style={{ color: 'var(--silver-50)' }}>{filtered.length}</strong> из {rows.length}</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Пользователь</th><th>Email / логин</th><th>Роль</th><th>Команда</th><th>Регистрация</th><th>Статус</th><th>Действия</th></tr></thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} style={u.isBlocked ? { opacity: 0.6 } : undefined}>
                  <td>
                    <span className="strong">{u.displayName}</span>
                    {u.playerId && <Link href={`/players/${u.playerId}`} className="tiny" style={{ display: 'block' }}>профиль игрока →</Link>}
                  </td>
                  <td><span className="small">{u.email}</span>{u.login && <span className="tiny dim" style={{ display: 'block' }}>логин: {u.login}</span>}</td>
                  <td>
                    <span className={cn('tag', u.role === 'admin' ? 'tag--burgundy' : u.role === 'player' ? 'tag--blue' : 'tag--silver')}>
                      {u.role === 'admin' ? (ADMIN_LEVEL_LABELS[u.adminLevel ?? ''] ?? ROLE_LABELS.admin) : ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td>{u.teamName ?? <span className="dim">—</span>}</td>
                  <td className="nowrap small">{formatDate(u.createdAt)}</td>
                  <td>{u.isBlocked ? <span className="tag tag--burgundy">Заблокирован</span> : <span className="tag tag--green">Активен</span>}</td>
                  <td>
                    {u.role === 'admin' ? (
                      <Link href="/admin/staff" className="btn btn-ghost btn-sm"><KeyRound size={13} aria-hidden="true" /> К сотрудникам</Link>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => resetPassword(u)} disabled={busy === `pwd-${u.id}`} title="Сгенерировать новый пароль и завершить все сессии пользователя">
                          {busy === `pwd-${u.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <KeyRound size={13} aria-hidden="true" />} Сбросить пароль
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => toggleBlock(u)} disabled={busy === `block-${u.id}`}>
                          {busy === `block-${u.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : u.isBlocked ? <Unlock size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />} {u.isBlocked ? 'Разблокировать' : 'Заблокировать'}
                        </button>
                        {u.id !== selfId && (
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(u)} disabled={busy === `del-${u.id}`}>
                            {busy === `del-${u.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Удалить
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={7} className="dim" style={{ textAlign: 'center', padding: 24 }}>Пользователи не найдены</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
