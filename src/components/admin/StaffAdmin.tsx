'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Copy, KeyRound, Loader2, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { formatDateTimeShort } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminStaffRow {
  id: number; displayName: string; email: string; login: string | null; adminLevel: string | null; createdAt: string;
  codeActive: boolean; codeCreatedAt: string | null; codeUsedAt: string | null; isBlocked: boolean;
}

interface SecretPanel { title: string; lines: Array<[string, string]>; code: string; }

export function StaffAdmin({ rows, selfId }: { rows: AdminStaffRow[]; selfId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [secret, setSecret] = useState<SecretPanel | null>(null);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({ displayName: '', email: '', login: '', password: '' });
  const [formErr, setFormErr] = useState('');
  const formRef = useRef<HTMLDivElement>(null);

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    setBusy('create');
    const res = await apiCall('/api/admin/staff', 'POST', {
      displayName: form.displayName, email: form.email, login: form.login, password: form.password || null,
    });
    setBusy(null);
    if (!res.ok) { setFormErr(res.fields.login || res.fields.email || res.error); return; }
    const lines: Array<[string, string]> = [
      ['Логин', String(res.data.login)], ['Email', String(res.data.email)],
    ];
    if (res.data.generatedPassword) lines.push(['Пароль (сгенерирован)', String(res.data.generatedPassword)]);
    setSecret({ title: `Администратор «${form.displayName}» создан`, lines, code: String(res.data.code) });
    setMsg({ type: 'success', text: String(res.data.message ?? 'Работник создан.') });
    setForm({ displayName: '', email: '', login: '', password: '' });
    router.refresh();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function newCode(u: AdminStaffRow) {
    if (!window.confirm(`Сгенерировать новый одноразовый код для «${u.displayName}»? Предыдущие неиспользованные коды будут отозваны.`)) return;
    setBusy(`code-${u.id}`);
    const res = await apiCall(`/api/admin/staff/${u.id}`, 'PATCH', { action: 'new-code' });
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setSecret({ title: `Новый код входа для «${u.displayName}»`, lines: [['Логин', u.login ?? '—']], code: String(res.data.code) });
    setMsg({ type: 'success', text: String(res.data.message ?? 'Код создан.') });
    router.refresh();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function remove(u: AdminStaffRow) {
    if (!window.confirm(`Удалить сотрудника «${u.displayName}» (${u.login ?? u.email})? Он потеряет доступ к админ-панели.`)) return;
    setBusy(`del-${u.id}`);
    const res = await apiCall(`/api/admin/staff/${u.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Сотрудник удалён.') });
    router.refresh();
  }

  async function copySecret() {
    if (!secret) return;
    const text = [secret.title, ...secret.lines.map(([k, v]) => `${k}: ${v}`), `Одноразовый код: ${secret.code}`].join('\n');
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard недоступен */ }
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {secret && (
        <div className="card card-pad" style={{ borderColor: 'rgba(51,214,159,.5)', background: 'linear-gradient(120deg, rgba(30,80,60,.5), rgba(19,21,24,.92))' }} role="status">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="eyebrow" style={{ color: 'var(--green-400)' }}><ShieldCheck size={14} aria-hidden="true" /> Данные для входа — показываются один раз</div>
              <h3 className="display" style={{ fontSize: '1.35rem', margin: '6px 0 10px' }}>{secret.title}</h3>
              <div style={{ display: 'grid', gap: 4 }} className="small">
                {secret.lines.map(([k, v]) => <div key={k}><span className="dim">{k}:</span> <strong className="mono" style={{ color: 'var(--silver-50)' }}>{v}</strong></div>)}
                <div><span className="dim">Одноразовый код:</span> <strong className="mono" style={{ fontSize: '1.15rem', color: '#fff', letterSpacing: '0.08em' }}>{secret.code}</strong></div>
              </div>
              <p className="tiny dim" style={{ marginTop: 8 }}>Передайте данные сотруднику по защищённому каналу. Код действует до первого успешного входа; затем потребуются логин и пароль.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={copySecret}>{copied ? <CheckCircle2 size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Скопировано' : 'Скопировать'}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSecret(null)}>Скрыть</button>
            </div>
          </div>
        </div>
      )}

      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'}`} role="status">{msg.type === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}<span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}

      <div className="admin-card" ref={formRef}>
        <div className="admin-card__title"><UserPlus size={17} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Добавить работника</div>
        <p className="small muted" style={{ marginBottom: 10 }}>
          Сотрудники не регистрируются сами: учётную запись и одноразовый код входа создаёт администратор. Код привязан к конкретному сотруднику и гасится после успешного входа.
        </p>
        {formErr && <div className="alert alert--error mb-2" role="alert"><span>{formErr}</span></div>}
        <form onSubmit={createStaff} className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', alignItems: 'end' }}>
          <div className="field">
            <label className="label" htmlFor="st-name">Имя и фамилия</label>
            <input id="st-name" className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required minLength={2} maxLength={50} placeholder="Марина Соколова" />
          </div>
          <div className="field">
            <label className="label" htmlFor="st-email">Email</label>
            <input id="st-email" className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required placeholder="staff@timewrest.ru" />
          </div>
          <div className="field">
            <label className="label" htmlFor="st-login">Логин</label>
            <input id="st-login" className="input" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} required pattern="[a-zA-Z0-9._\-]{3,32}" placeholder="press" />
          </div>
          <div className="field">
            <label className="label" htmlFor="st-pass">Пароль (необязательно)</label>
            <input id="st-pass" className="input" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={8} maxLength={72} placeholder="Пусто — сгенерируем сами" autoComplete="new-password" />
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={busy === 'create'}>{busy === 'create' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />} Создать и выдать код</button>
          </div>
        </form>
        <p className="hint" style={{ marginTop: 8 }}>
          Уровень доступа один — <strong>администратор</strong>: матчи и статистика, новости, команды, игроки, пользователи, сотрудники, режимы и турниры, спонсоры, «Досье», сезоны и журнал аудита. Топы рейтинга считаются автоматически из статистики матчей и вручную не редактируются.
        </p>
      </div>

      <div className="admin-card">
        <div className="admin-card__title"><KeyRound size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Сотрудники лиги <span className="tag tag--silver">{rows.length}</span></div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Сотрудник</th><th>Логин / email</th><th>Доступ</th><th>Одноразовый код</th><th>Действия</th></tr></thead>
            <tbody>
              {rows.map((u) => {
                const isSelf = u.id === selfId;
                return (
                  <tr key={u.id}>
                    <td><span className="strong">{u.displayName}</span>{isSelf && <span className="tag tag--blue" style={{ marginLeft: 6, fontSize: '0.6rem' }}>это вы</span>}<span className="tiny dim" style={{ display: 'block' }}>в команде с {formatDateTimeShort(u.createdAt)}</span></td>
                    <td><span className="small">{u.login ?? '—'}</span><span className="tiny dim" style={{ display: 'block' }}>{u.email}</span></td>
                    <td><span className="tag tag--blue">Администратор</span></td>
                    <td>
                      {u.codeActive ? <span className="tag tag--green">Активен · {formatDateTimeShort(u.codeCreatedAt)}</span> : u.codeUsedAt ? <span className="tag tag--dim">Использован · {formatDateTimeShort(u.codeUsedAt)}</span> : <span className="tag tag--amber">Нет активного кода</span>}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => newCode(u)} disabled={busy === `code-${u.id}`}>
                          {busy === `code-${u.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <KeyRound size={13} aria-hidden="true" />} Новый код
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(u)} disabled={isSelf || busy === `del-${u.id}`} title={isSelf ? 'Нельзя удалить себя' : undefined}>
                          {busy === `del-${u.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ marginTop: 10 }}>Новый код отзывает все предыдущие неиспользованные коды сотрудника. Сотрудник также может сам сгенерировать себе код в личном кабинете после входа.</p>
      </div>
    </div>
  );
}
