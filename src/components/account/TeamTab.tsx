'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, Check, CheckCircle2, Clock, Crown, ImageUp, Loader2, LogOut, Search, Send, Shield, Trash2, UserPlus, Users, X,
} from 'lucide-react';
import type { AccountData } from '@/lib/account-types';
import { cn, formatDate, formatDateTimeShort, POSITIONS, POSITION_SHORT } from '@/lib/format';
import { Avatar } from '@/components/Avatar';
import { apiCall, type Notify } from './shared';

interface Props {
  data: AccountData;
  notify: Notify;
  onUpgrade: () => void;
  busy: boolean;
}

export function TeamTab({ data, notify, onUpgrade, busy }: Props) {
  const { player, team, myInvites, myRequests, teams } = data;
  const router = useRouter();
  const [action, setAction] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<{ ok: boolean; error: string; data: Record<string, unknown> }>, onSuccess?: (msg: string) => void) {
    setAction(key);
    const res = await fn();
    setAction(null);
    if (!res.ok) { notify('error', res.error || 'Не удалось выполнить действие.'); return false; }
    notify('success', String(res.data.message ?? 'Готово.'));
    onSuccess?.(String(res.data.message ?? ''));
    router.refresh();
    return true;
  }

  if (!player) {
    return (
      <div className="card card-pad">
        <h2 style={{ fontSize: '1.5rem', marginBottom: 8 }}>Игровой профиль ещё не активирован</h2>
        <p className="small muted" style={{ marginBottom: 14 }}>
          Аккаунт гостя позволяет смотреть новости, ставить лайки, поддерживать лигу донатом и оформлять спонсорство. Чтобы создавать команду, вступать в составы и получать статистику, активируйте игровой профиль — это бесплатно и занимает секунду.
        </p>
        <button type="button" className="btn btn-primary" onClick={onUpgrade} disabled={busy}>Активировать профиль игрока</button>
      </div>
    );
  }

  if (!team) {
    return <FreeAgentView data={data} action={action} run={run} />;
  }

  return <TeamManagement data={data} team={team} action={action} run={run} router={router} notify={notify} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// Свободный агент: приглашения, создание команды, заявки, каталог команд
// ─────────────────────────────────────────────────────────────────────────────

function FreeAgentView({ data, action, run }: {
  data: AccountData; action: string | null;
  run: (key: string, fn: () => Promise<{ ok: boolean; error: string; data: Record<string, unknown> }>, onSuccess?: (msg: string) => void) => Promise<boolean>;
}) {
  const { myInvites, myRequests, teams, player } = data;
  const [create, setCreate] = useState({ name: '', city: '', description: '' });
  const [teamSearch, setTeamSearch] = useState('');
  const [applyingId, setApplyingId] = useState<number | null>(null);
  const [applyMessage, setApplyMessage] = useState('');

  const filtered = teams.filter((t) => {
    const q = teamSearch.trim().toLowerCase();
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || (t.city ?? '').toLowerCase().includes(q) || (t.captainName ?? '').toLowerCase().includes(q);
  });

  async function createTeam(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run('create', () => apiCall('/api/teams', 'POST', { name: create.name, city: create.city || null, description: create.description || null }));
    if (ok) setCreate({ name: '', city: '', description: '' });
  }

  async function apply(teamId: number) {
    const ok = await run(`apply-${teamId}`, () => apiCall(`/api/teams/${teamId}/join-request`, 'POST', { message: applyMessage || null }));
    if (ok) { setApplyingId(null); setApplyMessage(''); }
  }

  return (
    <div style={{ display: 'grid', gap: 'clamp(14px, 2vw, 20px)' }}>
      <div className="alert alert--info">
        <Users size={18} aria-hidden="true" />
        <span>
          <strong>{player?.name}</strong>, вы свободный агент. Примите приглашение команды, подайте заявку в понравившийся клуб или создайте свою команду.
          Один игрок может состоять только в одной команде одновременно.
        </span>
      </div>

      {myInvites.length > 0 && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.35rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Send size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Приглашения в команды <span className="badge-count">{myInvites.length}</span></h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {myInvites.map((inv) => (
              <div key={inv.id} className="roster-row">
                {inv.teamLogo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={inv.teamLogo} alt="" width={34} height={37} style={{ objectFit: 'contain' }} />
                )}
                <span className="roster-row__main">
                  <span className="roster-row__name"><Link href={`/teams/${inv.teamId}`}>{inv.teamName}</Link></span>
                  <span className="roster-row__sub">{inv.city ?? '—'} · приглашение от {formatDate(inv.createdAt)}</span>
                </span>
                <span className="roster-row__actions">
                  <button type="button" className="btn btn-primary btn-sm" disabled={action === `inv-${inv.id}`} onClick={() => run(`inv-${inv.id}`, () => apiCall(`/api/invites/${inv.id}`, 'PATCH', { action: 'accept' }))}>
                    {action === `inv-${inv.id}` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />} Принять
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={action === `inv-${inv.id}`} onClick={() => run(`inv-${inv.id}`, () => apiCall(`/api/invites/${inv.id}`, 'PATCH', { action: 'decline' }))}>
                    <X size={14} aria-hidden="true" /> Отклонить
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card card-pad">
        <h3 style={{ fontSize: '1.35rem', marginBottom: 4 }}>Создать свою команду</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>Вы станете капитаном: сможете приглашать игроков, подтверждать заявки и записывать команду в режимы. Название должно быть уникальным.</p>
        <form onSubmit={createTeam} className="form-grid">
          <div className="field">
            <label className="label" htmlFor="team-name">Название команды <span className="req">*</span></label>
            <input id="team-name" className="input" value={create.name} onChange={(e) => setCreate({ ...create, name: e.target.value })} placeholder="Например, «Метеор»" minLength={2} maxLength={40} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="team-city">Город</label>
            <input id="team-city" className="input" value={create.city} onChange={(e) => setCreate({ ...create, city: e.target.value })} placeholder="Москва" maxLength={60} />
          </div>
          <div className="field span-2">
            <label className="label" htmlFor="team-desc">Описание (необязательно)</label>
            <textarea id="team-desc" className="textarea" style={{ minHeight: 70 }} value={create.description} onChange={(e) => setCreate({ ...create, description: e.target.value })} placeholder="Стиль игры, амбиции, кого ищете в состав…" maxLength={600} />
          </div>
          <div className="span-2">
            <button type="submit" className="btn btn-primary" disabled={action === 'create'}>
              {action === 'create' ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Shield size={16} aria-hidden="true" />} Создать команду и стать капитаном
            </button>
          </div>
        </form>
      </div>

      {myRequests.length > 0 && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.35rem', marginBottom: 10 }}>Мои заявки в команды</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {myRequests.map((r) => (
              <div key={r.id} className="roster-row">
                {r.teamLogo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.teamLogo} alt="" width={30} height={33} style={{ objectFit: 'contain' }} />
                )}
                <span className="roster-row__main">
                  <span className="roster-row__name"><Link href={`/teams/${r.teamId}`}>{r.teamName}</Link></span>
                  <span className="roster-row__sub">от {formatDate(r.createdAt)}{r.message ? ` · «${r.message}»` : ''}</span>
                </span>
                <span className="roster-row__actions">
                  {r.status === 'pending' && (
                    <>
                      <span className="tag tag--amber"><Clock size={12} aria-hidden="true" /> На рассмотрении</span>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={action === `req-${r.id}`} onClick={() => run(`req-${r.id}`, () => apiCall(`/api/join-requests/${r.id}`, 'DELETE'))}>Отозвать</button>
                    </>
                  )}
                  {r.status === 'approved' && <span className="tag tag--green">Одобрена</span>}
                  {r.status === 'rejected' && <span className="tag tag--burgundy">Отклонена</span>}
                  {r.status === 'cancelled' && <span className="tag tag--dim">Отозвана</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card card-pad">
        <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
          <div>
            <h3 style={{ fontSize: '1.35rem' }}>Команды лиги</h3>
            <p className="small muted">Выберите клуб и подайте заявку — капитан подтвердит вступление.</p>
          </div>
          <div className="field" style={{ flex: '1 1 220px', maxWidth: 320 }}>
            <label className="label" htmlFor="team-search">Поиск команды</label>
            <div style={{ position: 'relative' }}>
              <Search size={15} aria-hidden="true" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--silver-400)' }} />
              <input id="team-search" className="input" style={{ paddingLeft: 34 }} value={teamSearch} onChange={(e) => setTeamSearch(e.target.value)} placeholder="Название, город, капитан" />
            </div>
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="empty-state"><b>Команды не найдены</b><span>Попробуйте изменить запрос или создайте свою команду.</span></div>
        ) : (
          <div className="grid grid-2" style={{ marginTop: 10 }}>
            {filtered.map((t) => {
              const pending = myRequests.some((r) => r.teamId === t.id && r.status === 'pending');
              const full = t.rosterCount >= 8;
              return (
                <div key={t.id} className="card card--graphite card-pad" style={{ padding: '0.9rem' }}>
                  <div className="flex items-start gap-3">
                    {t.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.logoUrl} alt="" width={48} height={53} style={{ objectFit: 'contain', flex: 'none' }} loading="lazy" />
                    ) : <span style={{ width: 48 }} />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link href={`/teams/${t.id}`} className="display" style={{ fontSize: '1.2rem', color: 'var(--silver-50)' }}>{t.name}</Link>
                      <div className="tiny dim">{t.city ?? '—'} · состав {t.rosterCount}/8 · капитан: {t.captainName ?? '—'}</div>
                      {t.description && <p className="tiny muted" style={{ marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{t.description}</p>}
                    </div>
                  </div>
                  <div style={{ marginTop: 10 }}>
                    {pending ? (
                      <span className="tag tag--amber"><Clock size={12} aria-hidden="true" /> Заявка отправлена</span>
                    ) : full ? (
                      <span className="tag tag--dim">Мест нет (8/8)</span>
                    ) : applyingId === t.id ? (
                      <div>
                        <textarea className="textarea" style={{ minHeight: 64, marginBottom: 8 }} maxLength={300} value={applyMessage} onChange={(e) => setApplyMessage(e.target.value)} placeholder="Сообщение капитану (необязательно): позиция, опыт…" aria-label="Сообщение капитану" />
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className="btn btn-primary btn-sm" disabled={action === `apply-${t.id}`} onClick={() => apply(t.id)}>
                            {action === `apply-${t.id}` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />} Отправить заявку
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setApplyingId(null); setApplyMessage(''); }}>Отмена</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setApplyingId(t.id); setApplyMessage(''); }}><Send size={14} aria-hidden="true" /> Подать заявку</button>
                        <Link href={`/teams/${t.id}`} className="btn btn-ghost btn-sm">Страница команды</Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Управление командой (капитан) и просмотр состава (игрок)
// ─────────────────────────────────────────────────────────────────────────────

function TeamManagement({ data, team, action, run, router, notify }: {
  data: AccountData; team: NonNullable<AccountData['team']>; action: string | null;
  run: (key: string, fn: () => Promise<{ ok: boolean; error: string; data: Record<string, unknown> }>, onSuccess?: (msg: string) => void) => Promise<boolean>;
  router: ReturnType<typeof useRouter>; notify: Notify;
}) {
  const { roster, pendingRequests, player } = data;
  const isCaptain = team.isCaptain;
  const starters = roster.filter((r) => r.rosterRole === 'starter');
  const subs = roster.filter((r) => r.rosterRole === 'sub');
  const others = roster.filter((r) => !r.isCaptain);

  const [edit, setEdit] = useState({ name: team.name, city: team.city ?? '', description: team.description ?? '' });
  useEffect(() => {
    setEdit({ name: team.name, city: team.city ?? '', description: team.description ?? '' });
  }, [team.name, team.city, team.description]);

  const [inviteQ, setInviteQ] = useState('');
  const [inviteResults, setInviteResults] = useState<Array<{ id: number; name: string; position: string; number: number | null; avatarUrl: string | null }>>([]);
  const [inviteSearched, setInviteSearched] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [transferTo, setTransferTo] = useState('');

  async function searchPlayers(e: React.FormEvent) {
    e.preventDefault();
    if (inviteQ.trim().length < 2) { notify('error', 'Введите минимум 2 символа имени игрока.'); return; }
    setInviteBusy(true);
    const res = await apiCall(`/api/players/search?q=${encodeURIComponent(inviteQ.trim())}`, 'GET');
    setInviteBusy(false);
    setInviteSearched(true);
    if (!res.ok) { notify('error', res.error); return; }
    setInviteResults((res.data.players as Array<{ id: number; name: string; position: string; number: number | null; avatarUrl: string | null }>) ?? []);
  }

  async function uploadLogo(file: File) {
    const fd = new FormData();
    fd.append('file', file);
    const ok = await run('logo', () => apiCall(`/api/teams/${team.id}/logo`, 'POST', fd));
    if (ok) router.refresh();
  }

  async function saveTeam(e: React.FormEvent) {
    e.preventDefault();
    await run('save-team', () => apiCall(`/api/teams/${team.id}`, 'PATCH', { name: edit.name, city: edit.city || null, description: edit.description || null }));
  }

  return (
    <div style={{ display: 'grid', gap: 'clamp(14px, 2vw, 20px)' }}>
      <div className="card card-pad">
        <div className="flex flex-wrap items-center gap-3">
          {team.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={team.logoUrl} alt={`Герб команды ${team.name}`} width={72} height={79} style={{ objectFit: 'contain', flex: 'none' }} />
          ) : <span style={{ width: 72 }} />}
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('tag', isCaptain ? 'tag--burgundy' : 'tag--blue')}>{isCaptain ? <><Crown size={12} aria-hidden="true" /> Капитан</> : 'Игрок состава'}</span>
              <span className="tag tag--silver">Состав {roster.length}/8</span>
              {team.rank && <span className="tag tag--blue">#{team.rank} в рейтинге · {team.points} очк.</span>}
            </div>
            <h2 className="display" style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.2rem)', marginTop: 6 }}>{team.name}</h2>
            <div className="small muted">{team.city ?? 'Город не указан'} · основа {starters.length}/6 · запасные {subs.length}/2</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/teams/${team.id}`} className="btn btn-outline btn-sm">Страница команды</Link>
            {isCaptain && <Link href="/modes" className="btn btn-primary btn-sm">Записать в режим</Link>}
          </div>
        </div>
        {roster.length < 6 && (
          <div className="alert alert--warn" style={{ marginTop: 12 }}><AlertCircle size={17} aria-hidden="true" /><span>В составе {roster.length} игроков. Для записи в режимы нужно минимум 6 — пригласите игроков или подтвердите заявки.</span></div>
        )}
      </div>

      {isCaptain && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.35rem', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={18} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Заявки на вступление
            {pendingRequests.length > 0 && <span className="badge-count">{pendingRequests.length}</span>}
          </h3>
          <p className="small muted" style={{ marginBottom: 10 }}>Игроки, которые хотят вступить в «{team.name}». Подтвердите или отклоните заявку.</p>
          {pendingRequests.length === 0 ? (
            <p className="small muted">Новых заявок нет. Когда игрок подаст заявку, она появится здесь.</p>
          ) : (
            <div className="roster-list">
              {pendingRequests.map((r) => (
                <div key={r.id} className="roster-row">
                  <Avatar name={r.name} src={r.avatarUrl} size="sm" />
                  <span className="roster-row__main">
                    <span className="roster-row__name"><Link href={`/players/${r.playerId}`}>{r.name}</Link></span>
                    <span className="roster-row__sub">{POSITIONS[r.position] ?? r.position}{r.number != null ? ` · №${r.number}` : ''} · заявка от {formatDateTimeShort(r.createdAt)}</span>
                    {r.message && <span className="small muted" style={{ display: 'block', marginTop: 3 }}>«{r.message}»</span>}
                  </span>
                  <span className="roster-row__actions">
                    <button type="button" className="btn btn-primary btn-sm" disabled={action === `decide-${r.id}` || roster.length >= 8} title={roster.length >= 8 ? 'В команде уже 8 игроков' : undefined} onClick={() => run(`decide-${r.id}`, () => apiCall(`/api/join-requests/${r.id}`, 'PATCH', { action: 'approve' }))}>
                      {action === `decide-${r.id}` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />} Принять
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={action === `decide-${r.id}`} onClick={() => run(`decide-${r.id}`, () => apiCall(`/api/join-requests/${r.id}`, 'PATCH', { action: 'reject' }))}>
                      <X size={14} aria-hidden="true" /> Отклонить
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 style={{ fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: 8 }}><Users size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Состав команды</h3>
          <div className="flex gap-1 flex-wrap">
            <span className="tag tag--silver">Основа: {starters.length}/6</span>
            <span className="tag">Запас: {subs.length}/2</span>
          </div>
        </div>
        {[
          { title: 'Основа (стартовая шестёрка)', list: starters },
          { title: 'Запасные', list: subs },
        ].map((group) => (
          <div key={group.title} style={{ marginTop: 10 }}>
            <div className="label mb-1">{group.title}</div>
            {group.list.length === 0 ? <p className="small muted">Пока никого.</p> : (
              <div className="roster-list">
                {group.list.map((m) => (
                  <div key={m.playerId} className="roster-row">
                    <span className="roster-row__num">{m.number != null ? `#${m.number}` : '—'}</span>
                    <Avatar name={m.name} src={m.avatarUrl} size="sm" />
                    <span className="roster-row__main">
                      <span className="roster-row__name">
                        <Link href={`/players/${m.playerId}`}>{m.name}</Link>{' '}
                        {m.isCaptain && <span className="tag tag--amber" style={{ fontSize: '0.58rem', padding: '0.08rem 0.35rem', verticalAlign: 'middle' }}><Crown size={10} aria-hidden="true" /> Капитан</span>}
                        {m.playerId === player?.id && <span className="tag tag--blue" style={{ fontSize: '0.58rem', padding: '0.08rem 0.35rem', verticalAlign: 'middle' }}>Это вы</span>}
                      </span>
                      <span className="roster-row__sub">{POSITION_SHORT[m.position] ?? m.position} · {m.matches} матчей · {m.goals} Г · {m.assists} А · {m.points} очк.</span>
                    </span>
                    {isCaptain && m.playerId !== player?.id && (
                      <span className="roster-row__actions">
                        {m.rosterRole === 'starter' ? (
                          <button type="button" className="btn btn-outline btn-sm" disabled={action === `role-${m.playerId}`} onClick={() => run(`role-${m.playerId}`, () => apiCall(`/api/teams/${team.id}/members/${m.playerId}`, 'PATCH', { rosterRole: 'sub' }))}>В запас</button>
                        ) : (
                          <button type="button" className="btn btn-outline btn-sm" disabled={action === `role-${m.playerId}`} onClick={() => run(`role-${m.playerId}`, () => apiCall(`/api/teams/${team.id}/members/${m.playerId}`, 'PATCH', { rosterRole: 'starter' }))}>В основу</button>
                        )}
                        <button type="button" className="btn btn-danger btn-sm" disabled={action === `kick-${m.playerId}`} onClick={() => { if (window.confirm(`Исключить ${m.name} из команды «${team.name}»?`)) void run(`kick-${m.playerId}`, () => apiCall(`/api/teams/${team.id}/members/${m.playerId}`, 'DELETE')); }}>
                          <Trash2 size={14} aria-hidden="true" /> Исключить
                        </button>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {isCaptain && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.35rem', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}><UserPlus size={18} aria-hidden="true" style={{ color: 'var(--green-400)' }} /> Пригласить игрока</h3>
          <p className="small muted" style={{ marginBottom: 10 }}>Найдите свободного агента по имени и отправьте приглашение. Приглашение придёт игроку в личный кабинет.</p>
          <form onSubmit={searchPlayers} className="flex flex-wrap items-end gap-2">
            <div className="field grow" style={{ minWidth: 200 }}>
              <label className="label" htmlFor="invite-q">Имя игрока (без команды)</label>
              <input id="invite-q" className="input" value={inviteQ} onChange={(e) => setInviteQ(e.target.value)} placeholder="Например, Артём" maxLength={60} />
            </div>
            <button type="submit" className="btn btn-outline" disabled={inviteBusy}>{inviteBusy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />} Найти</button>
          </form>
          {inviteSearched && (
            <div style={{ marginTop: 10 }}>
              {inviteResults.length === 0 ? (
                <p className="small muted">Свободных игроков по запросу не найдено. Игрок должен быть зарегистрирован как игрок и не состоять в команде.</p>
              ) : (
                <div className="roster-list">
                  {inviteResults.map((p) => (
                    <div key={p.id} className="roster-row">
                      <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                      <span className="roster-row__main">
                        <span className="roster-row__name"><Link href={`/players/${p.id}`}>{p.name}</Link></span>
                        <span className="roster-row__sub">{POSITIONS[p.position] ?? p.position}{p.number != null ? ` · №${p.number}` : ''} · свободный агент</span>
                      </span>
                      <span className="roster-row__actions">
                        <button type="button" className="btn btn-primary btn-sm" disabled={action === `invite-${p.id}` || roster.length >= 8} onClick={() => run(`invite-${p.id}`, () => apiCall(`/api/teams/${team.id}/invite`, 'POST', { playerId: p.id }))}>
                          {action === `invite-${p.id}` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />} Пригласить
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {isCaptain && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.35rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}><Shield size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Настройки команды</h3>
          <form onSubmit={saveTeam} className="form-grid">
            <div className="field">
              <label className="label" htmlFor="edit-team-name">Название</label>
              <input id="edit-team-name" className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} minLength={2} maxLength={40} required />
            </div>
            <div className="field">
              <label className="label" htmlFor="edit-team-city">Город</label>
              <input id="edit-team-city" className="input" value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} maxLength={60} />
            </div>
            <div className="field span-2">
              <label className="label" htmlFor="edit-team-desc">Описание</label>
              <textarea id="edit-team-desc" className="textarea" style={{ minHeight: 70 }} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={600} />
            </div>
            <div className="span-2 flex flex-wrap items-center gap-2">
              <button type="submit" className="btn btn-primary" disabled={action === 'save-team'}>{action === 'save-team' ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />} Сохранить изменения</button>
              <label className="btn btn-outline" style={{ cursor: 'pointer' }}>
                <ImageUp size={16} aria-hidden="true" /> {action === 'logo' ? 'Загрузка…' : 'Загрузить логотип'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = ''; }} />
              </label>
              <span className="hint">JPG, PNG, WebP или GIF до 2 МБ.</span>
            </div>
          </form>
        </div>
      )}

      {isCaptain && others.length > 0 && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.35rem', marginBottom: 4 }}>Передать капитанство</h3>
          <p className="small muted" style={{ marginBottom: 10 }}>Новый капитан получит право управлять составом и записывать команду в режимы. После передачи вы станет обычным игроком.</p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="field grow" style={{ minWidth: 200 }}>
              <label className="label" htmlFor="transfer-to">Новый капитан</label>
              <select id="transfer-to" className="select" value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
                <option value="">— выберите игрока —</option>
                {others.map((m) => <option key={m.playerId} value={m.playerId}>{m.name} · {POSITIONS[m.position] ?? m.position}</option>)}
              </select>
            </div>
            <button type="button" className="btn btn-outline" disabled={!transferTo || action === 'transfer'} onClick={() => { if (window.confirm('Передать капитанство выбранному игроку?')) void run('transfer', () => apiCall(`/api/teams/${team.id}/transfer`, 'POST', { playerId: Number(transferTo) })).then((ok) => { if (ok) setTransferTo(''); }); }}>
              {action === 'transfer' ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Crown size={16} aria-hidden="true" />} Передать капитанство
            </button>
          </div>
        </div>
      )}

      <div className="card card--graphite card-pad">
        <h3 style={{ fontSize: '1.15rem', marginBottom: 6, color: isCaptain ? 'var(--amber-400)' : 'var(--silver-100)' }}>{isCaptain ? 'Покинуть команду или расформировать' : 'Покинуть команду'}</h3>
        {isCaptain ? (
          roster.length <= 1 ? (
            <>
              <p className="small muted" style={{ marginBottom: 10 }}>Вы единственный участник команды. Расформирование удалит команду из каталога и отменит её записи в режимы.</p>
              <button type="button" className="btn btn-danger" disabled={action === 'disband'} onClick={() => { if (window.confirm(`Расформировать команду «${team.name}»? Действие нельзя отменить.`)) void run('disband', () => apiCall(`/api/teams/${team.id}`, 'DELETE')); }}>
                {action === 'disband' ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Расформировать команду
              </button>
            </>
          ) : (
            <p className="small muted">Вы капитан, поэтому не можете просто покинуть команду. Передайте капитанство одному из игроков (блок выше) — после этого сможете выйти как обычный игрок или остаться в составе.</p>
          )
        ) : (
          <>
            <p className="small muted" style={{ marginBottom: 10 }}>Вы выйдете из состава «{team.name}». Вернуться можно будет через новую заявку или приглашение капитана.</p>
            <button type="button" className="btn btn-danger" disabled={action === 'leave'} onClick={() => { if (window.confirm(`Покинуть команду «${team.name}»?`)) void run('leave', () => apiCall(`/api/teams/${team.id}/leave`, 'POST')); }}>
              {action === 'leave' ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <LogOut size={16} aria-hidden="true" />} Покинуть команду
            </button>
          </>
        )}
      </div>
    </div>
  );
}
