'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, CheckCircle2, Copy, Crown, KeyRound, LayoutDashboard, Mail, Settings, Shield, Sparkles, Trophy, User, UserPlus, Users,
} from 'lucide-react';
import type { AccountData } from '@/lib/account-types';
import { cn, formatDate, formatDateTime, ROLE_LABELS, POSITIONS } from '@/lib/format';
import { Avatar } from '@/components/Avatar';
import { SponsorTiles } from '@/components/SponsorTiles';
import { apiCall, type Notify } from './shared';
import { TeamTab } from './TeamTab';
import { SettingsTab } from './SettingsTab';
import { TeamMailTab } from './TeamMailTab';

type Tab = 'overview' | 'team' | 'mail' | 'settings';

export function AccountClient({ data, initialTab }: { data: AccountData; initialTab: Tab }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const notify: Notify = (type, text) => {
    setNotice({ type, text });
    if (type === 'success') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function switchTab(next: Tab) {
    setTab(next);
    setNotice(null);
    router.replace(`/account?tab=${next}`, { scroll: false });
  }

  const pendingCount = data.myInvites.length + data.pendingRequests.length;
  const u = data.user;

  async function upgradeToPlayer() {
    setBusy(true);
    const res = await apiCall('/api/account/upgrade-player', 'POST');
    setBusy(false);
    if (!res.ok) { notify('error', res.error); return; }
    notify('success', String(res.data.message ?? 'Игровой профиль активирован.'));
    switchTab('team');
    router.refresh();
  }

  async function regenerateCode() {
    setBusy(true);
    const res = await apiCall('/api/account/regenerate-code', 'POST');
    setBusy(false);
    if (!res.ok) { notify('error', res.error); return; }
    notify('success', `Новый одноразовый код: ${String(res.data.code)} — сохраните его, он показывается один раз и действует до первого входа.`);
    router.refresh();
  }

  return (
    <div>
      {/* Шапка профиля */}
      <div className="card card--cut card-pad mb-3" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ height: 86, background: 'linear-gradient(110deg, #2a2d32, #15171a 55%, #3a1c0d)', position: 'relative' }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(-45deg, rgba(255,255,255,.05) 0 2px, transparent 2px 18px)' }} aria-hidden="true" />
        </div>
        <div style={{ padding: '0 1.4rem 1.4rem', marginTop: -46, display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end', position: 'relative' }}>
          <Avatar name={u.displayName} src={u.avatarUrl} size="xl" />
          <div style={{ flex: '1 1 240px', minWidth: 0 }}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('tag', u.role === 'admin' ? 'tag--burgundy' : u.role === 'player' ? 'tag--blue' : 'tag--silver')}>
                {u.role === 'admin' ? (u.adminLevelLabel ?? ROLE_LABELS.admin) : ROLE_LABELS[u.role]}
              </span>
              {data.team && <Link href={`/teams/${data.team.id}`} className="tag tag--green">Команда: {data.team.name}</Link>}
              {!data.player && <span className="tag tag--dim">Без игрового профиля</span>}
            </div>
            <h2 className="display" style={{ fontSize: 'clamp(1.7rem, 3.6vw, 2.5rem)', marginTop: 8 }}>{u.displayName}</h2>
            <div className="small muted">{u.email}{u.login ? ` · логин: ${u.login}` : ''} · в лиге с {formatDate(u.createdAt)}</div>
          </div>
          {data.rating && (
            <div style={{ textAlign: 'right' }}>
              <div className="tiny dim uppercase" style={{ letterSpacing: '0.12em' }}>Очки в сезоне</div>
              <div className="display" style={{ fontSize: '2.6rem', fontWeight: 700, lineHeight: 1 }}>{data.rating.points}</div>
              <div className="tiny muted">{data.rating.rank ? `#${data.rating.rank} из ${data.rating.totalPlayers}` : 'пока без рейтинга'}</div>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className={`alert ${notice.type === 'success' ? 'alert--success' : 'alert--error'} mb-3`} role="status">
          {notice.type === 'success' ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
          <span style={{ wordBreak: 'break-word' }}>{notice.text}</span>
          <button type="button" className="link-like" style={{ marginLeft: 'auto', fontSize: '0.8rem' }} onClick={() => setNotice(null)}>Скрыть</button>
        </div>
      )}

      <div className="account-grid">
        <aside className="account-side">
          <div className="card card-pad" style={{ padding: '0.7rem' }}>
            <nav className="account-nav" aria-label="Разделы кабинета">
              <button type="button" className={cn('account-nav__item', tab === 'overview' && 'account-nav__item--active')} onClick={() => switchTab('overview')}>
                <User size={17} aria-hidden="true" /> Обзор
              </button>
              <button type="button" className={cn('account-nav__item', tab === 'team' && 'account-nav__item--active')} onClick={() => switchTab('team')}>
                <Shield size={17} aria-hidden="true" /> Команда
                {pendingCount > 0 && <span className="badge-count" style={{ marginLeft: 'auto' }}>{pendingCount}</span>}
              </button>
              <button type="button" className={cn('account-nav__item', tab === 'mail' && 'account-nav__item--active')} onClick={() => switchTab('mail')} data-testid="account-nav-mail">
                <Mail size={17} aria-hidden="true" /> Почта команды
                {data.teamMailUnread > 0 && <span className="badge-count" style={{ marginLeft: 'auto' }}>{data.teamMailUnread}</span>}
              </button>
              <button type="button" className={cn('account-nav__item', tab === 'settings' && 'account-nav__item--active')} onClick={() => switchTab('settings')}>
                <Settings size={17} aria-hidden="true" /> Настройки
              </button>
            </nav>
            {u.isStaff && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'grid', gap: 6 }}>
                <Link href="/admin" className="btn btn-primary btn-sm btn-block"><LayoutDashboard size={15} aria-hidden="true" /> Админ-панель</Link>
                {u.canManageStaff && (
                  <Link href="/admin/staff?add=1" className="btn btn-outline btn-sm btn-block"><UserPlus size={15} aria-hidden="true" /> Добавить работника</Link>
                )}
              </div>
            )}
          </div>
        </aside>

        <div style={{ minWidth: 0 }}>
          {tab === 'overview' && (
            <OverviewTab data={data} onUpgrade={upgradeToPlayer} busy={busy} onRegenerateCode={regenerateCode} onGoTeam={() => switchTab('team')} />
          )}
          {tab === 'team' && <TeamTab data={data} notify={notify} onUpgrade={upgradeToPlayer} busy={busy} />}
          {tab === 'mail' && <TeamMailTab data={data} notify={notify} />}
          {tab === 'settings' && <SettingsTab data={data} notify={notify} />}
        </div>
      </div>
    </div>
  );
}

function OverviewTab({ data, onUpgrade, busy, onRegenerateCode, onGoTeam }: { data: AccountData; onUpgrade: () => void; busy: boolean; onRegenerateCode: () => void; onGoTeam: () => void }) {
  const { user, player, team, rating, sponsors, trophies, staff, seasonName } = data;
  return (
    <div style={{ display: 'grid', gap: 'clamp(14px, 2vw, 20px)' }}>
      {!player && (
        <div className="card card-pad" style={{ background: 'linear-gradient(110deg, rgba(255,106,26,.2), rgba(19,21,24,.94) 60%)' }}>
          <h3 style={{ fontSize: '1.4rem', marginBottom: 6 }}>Вы в лиге как гость</h3>
          <p className="small muted" style={{ marginBottom: 12 }}>
            Вам доступны новости, лайки, донаты и спонсорство. Активируйте игровой профиль — и сможете создать команду или вступить в существующую, получать статистику и место в рейтинге.
          </p>
          <button type="button" className="btn btn-primary" onClick={onUpgrade} disabled={busy}>Стать игроком</button>
        </div>
      )}

      {player && rating && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 style={{ fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Моя статистика · {seasonName}</h3>
            <Link href={`/players/${player.id}`} className="link-arrow">Публичный профиль →</Link>
          </div>
          <div className="stat-grid">
            <div className="stat-box stat-box--accent"><b>{rating.points}</b><span>Очки</span></div>
            <div className="stat-box stat-box--blue"><b>{rating.rank ? `#${rating.rank}` : '—'}</b><span>Место в рейтинге</span></div>
            <div className="stat-box"><b>{rating.matches}</b><span>Матчи</span></div>
            <div className="stat-box"><b>{rating.goals}</b><span>Голы</span></div>
            <div className="stat-box"><b>{rating.assists}</b><span>Ассисты</span></div>
            <div className="stat-box"><b>{rating.mvp}</b><span>MVP</span></div>
            <div className="stat-box"><b>{rating.cleanSheets}</b><span>Сухие матчи</span></div>
            <div className="stat-box"><b>{trophies.length}</b><span>Трофеи (всего)</span></div>
          </div>
        </>
      )}

      {player && (
        <div className="card card-pad">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <Avatar name={player.name} src={player.avatarUrl} size="lg" />
              <div>
                <div className="label">Игровой профиль</div>
                <div className="display" style={{ fontSize: '1.4rem', margin: '2px 0' }}>{player.name}</div>
                <div className="small muted">{POSITIONS[player.position] ?? player.position}{player.number != null ? ` · №${player.number}` : ''}</div>
              </div>
            </div>
            {team ? (
              <div style={{ textAlign: 'right' }}>
                <div className="label">Команда</div>
                <Link href={`/teams/${team.id}`} className="display" style={{ fontSize: '1.3rem', color: 'var(--silver-50)', display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  {team.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={team.logoUrl} alt="" width={30} height={33} style={{ objectFit: 'contain' }} />
                  )}
                  {team.name}
                </Link>
                <div className="tiny muted">{team.isCaptain ? 'Вы капитан' : 'Игрок состава'} · {team.points} очков{team.rank ? ` · #${team.rank} в рейтинге` : ''}</div>
                <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={onGoTeam}>Управление командой</button>
              </div>
            ) : (
              <div style={{ textAlign: 'right' }}>
                <div className="label">Команда</div>
                <div className="small muted" style={{ margin: '4px 0 8px' }}>Вы свободный агент</div>
                <button type="button" className="btn btn-primary btn-sm" onClick={onGoTeam}>Найти команду</button>
              </div>
            )}
          </div>
        </div>
      )}

      {user.isStaff && staff && (
        <div className="card card-pad">
          <h3 style={{ fontSize: '1.3rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={18} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Вход для сотрудника</h3>
          <p className="small muted" style={{ marginBottom: 10 }}>
            Уровень доступа: <strong style={{ color: 'var(--silver-50)' }}>{user.adminLevelLabel}</strong>. Вход выполняется по одноразовому коду, затем по логину и паролю.
            Коды не хранятся в открытом виде; новый код отзывает предыдущие.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('tag', staff.codeActive ? 'tag--green' : 'tag--amber')}>{staff.codeActive ? 'Одноразовый код активен' : 'Активного кода нет'}</span>
            {staff.codeCreatedAt && <span className="tiny dim">создан {formatDateTime(staff.codeCreatedAt)}</span>}
            <button type="button" className="btn btn-outline btn-sm" onClick={onRegenerateCode} disabled={busy}><Copy size={14} aria-hidden="true" /> Сгенерировать новый код входа</button>
          </div>
          <p className="tiny dim" style={{ marginTop: 8 }}>Если вы уже вошли — просто скопируйте новый код и используйте его при следующем входе. Код показывается один раз.</p>
        </div>
      )}

      <div className="card card-pad">
        <h3 style={{ fontSize: '1.3rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Мои спонсоры</h3>
        {sponsors.length > 0 ? (
          <SponsorTiles sponsors={sponsors.map((s) => ({
            id: s.id, name: s.name, kind: s.kind as 'company' | 'person', entityType: s.entityType as 'team' | 'player',
            teamId: null, playerId: null, logoUrl: s.logoUrl, amount: 0, currency: 'RUB', startsAt: '', endsAt: s.endsAt,
            status: 'active', notes: null, createdAt: '', isActiveNow: true, entityName: s.entityName,
          }))} />
        ) : (
          <p className="small muted">Пока никто не спонсирует вас или вашу команду. <Link href="/support?tab=sponsor" style={{ textDecoration: 'underline' }}>Расскажите о спонсорстве друзьям</Link> — логотип появится на странице игрока или команды.</p>
        )}
      </div>

      <div className="card card-pad">
        <h3 style={{ fontSize: '1.3rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Trophy size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Трофеи и награды</h3>
        {trophies.length > 0 ? (
          <div className="trophy-list">
            {trophies.map((t) => (
              <div key={t.id} className="trophy-item">
                <span className="trophy-item__icon"><Crown size={18} aria-hidden="true" /></span>
                <span><b>{t.title}</b><span>{t.kind === 'monthly_cup' ? 'Месячный турнир' : 'Награда сезона'} · {formatDate(t.awardedAt)}</span></span>
              </div>
            ))}
          </div>
        ) : (
          <p className="small muted">Трофеев пока нет. Участвуйте в матчах и ежемесячных турнирах — и они обязательно появятся.</p>
        )}
      </div>

      <div className="card card--graphite card-pad">
        <h3 style={{ fontSize: '1.1rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}><Users size={16} aria-hidden="true" /> Данные аккаунта</h3>
        <div className="grid grid-2" style={{ gap: '0.5rem 1.4rem', fontSize: '0.88rem' }}>
          <div><span className="dim">Email:</span> {user.email}</div>
          <div><span className="dim">Роль:</span> {user.role === 'admin' ? (user.adminLevelLabel ?? ROLE_LABELS.admin) : ROLE_LABELS[user.role]}</div>
          <div><span className="dim">Регистрация:</span> {formatDate(user.createdAt)}</div>
          <div><span className="dim">Сезон:</span> {seasonName}</div>
        </div>
      </div>
    </div>
  );
}
