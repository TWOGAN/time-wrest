import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertCircle, Crown, Medal, Settings, Shield, Star, Target } from 'lucide-react';
import { getTeamProfile } from '@/lib/data';
import { getSessionUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { getActiveMembership, getPlayerByUserId } from '@/lib/teams';
import { formatDate, formatMoney, cn, POSITION_SHORT, POSITIONS } from '@/lib/format';
import { Avatar } from '@/components/Avatar';
import { MatchListItem } from '@/components/MatchListItem';
import { SponsorTiles } from '@/components/SponsorTiles';
import { TeamJoinPanel } from '@/components/TeamJoinPanel';
import { AdminTeamQuickEdit } from '@/components/admin/AdminTeamQuickEdit';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = getTeamProfile(Number(id), null);
  if (!data) return { title: 'Команда не найдена' };
  return {
    title: `Команда «${data.team.name}»${data.team.city ? ` · ${data.team.city}` : ''}`,
    description: data.team.description ?? `Профиль команды «${data.team.name}» в футбольной лиге «TIME WREST»: состав, статистика, трофеи, спонсоры и матчи.`,
  };
}

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  let viewer: { userId: number; playerId: number | null; teamId: number | null; isCaptain: boolean } | null = null;
  if (user) {
    const player = getPlayerByUserId(user.id);
    const membership = player ? getActiveMembership(player.id) : null;
    viewer = { userId: user.id, playerId: player?.id ?? null, teamId: membership?.teamId ?? null, isCaptain: !!membership?.isCaptain };
  }
  const data = getTeamProfile(Number(id), viewer);
  if (!data) notFound();
  const canAdminEdit = hasPermission(user, 'teams.manage');
  const { team, roster, rating, sponsors, trophies, registrations, matches, viewer: v } = data;
  const starters = roster.filter((p) => p.rosterRole === 'starter');
  const subs = roster.filter((p) => p.rosterRole === 'sub');
  const canJoin = !!viewer && !!viewer.playerId && !v.hasTeam;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsTeam',
    name: team.name,
    sport: 'Футбол 6×6',
    location: team.city ?? undefined,
    logo: team.logoUrl ?? undefined,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="profile-hero">
        <div className="container">
          <div className="breadcrumbs">
            <Link href="/">Главная</Link><span className="sep">/</span><Link href="/top?tab=teams">Команды</Link><span className="sep">/</span><span>{team.name}</span>
          </div>
          <div className="profile-hero__grid">
            {team.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={team.logoUrl} alt={`Герб команды ${team.name}`} width={160} height={175} style={{ width: 'clamp(110px, 14vw, 164px)', height: 'auto', filter: 'drop-shadow(0 22px 30px rgba(0,0,0,.55))' }} />
            ) : null}
            <div className="profile-hero__info">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tag tag--blue"><Shield size={12} aria-hidden="true" /> Команда лиги</span>
                {team.status === 'disbanded' && <span className="tag tag--dim">Расформирована</span>}
                {rating.rank && <span className="tag tag--silver">{rating.rank} место в рейтинге</span>}
                <span className="tag">{formatDate(team.createdAt)}</span>
              </div>
              <h1 className="profile-hero__name" style={{ marginTop: 10 }}>{team.name}</h1>
              <div className="profile-hero__meta">
                {team.city && <span>{team.city}</span>}
                {team.captainPlayerId && data.captainName && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Crown size={15} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Капитан: <Link href={`/players/${team.captainPlayerId}`} style={{ color: 'var(--silver-50)', textDecoration: 'underline', textUnderlineOffset: 3 }}>{data.captainName}</Link>
                  </span>
                )}
                <span>Состав: {roster.length}/8</span>
              </div>
              {v.isCaptain && (
                <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
                  <Link href="/account?tab=team" className="btn btn-primary btn-sm"><Settings size={15} aria-hidden="true" /> Управлять командой</Link>
                  <Link href="/modes" className="btn btn-outline btn-sm">Записать в режим</Link>
                </div>
              )}
              {canAdminEdit && (
                <AdminTeamQuickEdit
                  team={{ id: team.id, name: team.name, city: team.city, description: team.description, logoUrl: team.logoUrl }}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          {team.description && <p className="lead" style={{ maxWidth: 840, marginBottom: 22 }}>{team.description}</p>}

          <div className="stat-grid mb-3">
            <div className="stat-box stat-box--accent"><b>{rating.points}</b><span>Очки сезона</span></div>
            <div className="stat-box"><b>{rating.rank ? `#${rating.rank}` : '—'}</b><span>Место в рейтинге</span></div>
            <div className="stat-box"><b>{rating.matches}</b><span>Матчей</span></div>
            <div className="stat-box"><b>{rating.wins}–{rating.draws}–{rating.losses}</b><span>В · Н · П</span></div>
            <div className="stat-box"><b>{rating.goalsFor}:{rating.goalsAgainst}</b><span>Мячи за/против</span></div>
            <div className="stat-box"><b>{rating.cleanSheets}</b><span>Сухих матчей</span></div>
            <div className="stat-box"><b>{rating.trophies}</b><span>Кубков в сезоне</span></div>
          </div>

          <div className="grid grid-2-1">
            <div style={{ display: 'grid', gap: 'clamp(16px, 2.2vw, 24px)' }}>
              <div className="card card-pad">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h2 style={{ fontSize: '1.45rem' }}>Состав команды</h2>
                  <div className="flex gap-1">
                    <span className="tag tag--silver">Основа: {starters.length}/6</span>
                    <span className="tag">Запас: {subs.length}/2</span>
                  </div>
                </div>

                {[
                  { title: 'Основа', players: starters },
                  { title: 'Запасные', players: subs },
                ].map((group) => (
                  <div key={group.title} style={{ marginTop: 12 }}>
                    <div className="label mb-1">{group.title}</div>
                    {group.players.length === 0 ? <p className="small muted">Пока никого.</p> : (
                      <div className="roster-list">
                        {group.players.map((p) => (
                          <div key={p.playerId} className="roster-row">
                            <span className="roster-row__num">{p.number != null ? `#${p.number}` : '—'}</span>
                            <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                            <span className="roster-row__main">
                              <span className="roster-row__name">
                                <Link href={`/players/${p.playerId}`}>{p.name}</Link>{' '}
                                {p.isCaptain && <span className="tag tag--amber" style={{ fontSize: '0.58rem', padding: '0.08rem 0.35rem', verticalAlign: 'middle' }}><Crown size={10} aria-hidden="true" /> Капитан</span>}
                              </span>
                              <span className="roster-row__sub">{POSITIONS[p.position] ?? p.position} · {p.matches} матчей · {p.goals} Г · {p.assists} А</span>
                            </span>
                            <span className="roster-row__actions">
                              <span className="tag" title="Очки игрока в сезоне">{p.points} очк.</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {roster.length < 6 && (
                  <div className="alert alert--warn" style={{ marginTop: 12 }}>
                    <AlertCircle size={17} aria-hidden="true" /> <span>В составе меньше 6 игроков — запись в режимы недоступна, пока капитан не доберёт состав.</span>
                  </div>
                )}
              </div>

              <div className="card card-pad">
                <h2 style={{ fontSize: '1.45rem', marginBottom: 10 }}>Матчи</h2>
                {matches.length > 0 ? (
                  <div>{matches.map((m) => <MatchListItem key={m.id} match={m} />)}</div>
                ) : (
                  <p className="small muted">Команда ещё не играла в этом сезоне. Следите за расписанием в разделе «Режимы».</p>
                )}
              </div>
            </div>

            <aside style={{ display: 'grid', gap: 'clamp(16px, 2.2vw, 24px)', alignContent: 'start' }}>
              {canJoin && !v.isMember && (
                <div>
                  {v.pendingRequest ? (
                    <div className="alert alert--warn"><AlertCircle size={18} aria-hidden="true" /><span>Ваша заявка в «{team.name}» на рассмотрении у капитана. Ответ появится в личном кабинете.</span></div>
                  ) : v.rosterFull ? (
                    <div className="alert alert--info"><AlertCircle size={18} aria-hidden="true" /><span>В команде уже 8 игроков — свободных мест нет. Загляните в другие команды.</span></div>
                  ) : (
                    <TeamJoinPanel teamId={team.id} teamName={team.name} isGuest={false} loggedIn={!!user} loginNext={`/teams/${team.id}`} />
                  )}
                </div>
              )}
              {!user && (
                <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
                  <p className="small muted" style={{ marginBottom: 10 }}>Игрок без команды? Войдите и подайте заявку капитану «{team.name}».</p>
                  <Link href={`/login?next=${encodeURIComponent(`/teams/${team.id}`)}`} className="btn btn-outline btn-block">Войти в аккаунт</Link>
                </div>
              )}
              {user && !viewer?.playerId && !v.isCaptain && (
                <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
                  <p className="small muted" style={{ marginBottom: 10 }}>Чтобы подавать заявки в команды, активируйте игровой профиль в личном кабинете.</p>
                  <Link href="/account?tab=team" className="btn btn-outline btn-block">Активировать профиль игрока</Link>
                </div>
              )}
              {viewer && v.hasTeam && !v.isMember && (
                <div className="alert alert--info"><AlertCircle size={18} aria-hidden="true" /><span>Вы уже состоите в другой команде. Один игрок может играть только за одну команду одновременно.</span></div>
              )}

              <div className="card card-pad">
                <h2 style={{ fontSize: '1.25rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Star size={17} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Спонсоры команды</h2>
                {sponsors.length > 0 ? (
                  <SponsorTiles sponsors={sponsors} />
                ) : (
                  <p className="small muted">У команды пока нет спонсоров. <Link href={`/support?tab=sponsor`} style={{ textDecoration: 'underline' }}>Стать спонсором</Link></p>
                )}
              </div>

              <div className="card card-pad">
                <h2 style={{ fontSize: '1.25rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Medal size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Трофеи и награды</h2>
                {trophies.length > 0 ? (
                  <div className="trophy-list">
                    {trophies.map((tr) => (
                      <div key={tr.id} className="trophy-item">
                        <span className="trophy-item__icon"><Crown size={18} aria-hidden="true" /></span>
                        <span>
                          <b>{tr.title}</b>
                          <span>{tr.kind === 'monthly_cup' ? 'Месячный турнир' : 'Награда сезона'} · {formatDate(tr.awardedAt)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="small muted">Трофеев пока нет. Первый шаг — Кубок месяца в разделе «Режимы».</p>
                )}
              </div>

              <div className="card card-pad">
                <h2 style={{ fontSize: '1.25rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Target size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Записи в режимы</h2>
                {registrations.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {registrations.map((r) => (
                      <span key={r.id} className="tag tag--blue" style={{ fontSize: '0.72rem' }}>
                        {r.modeName}{r.tournamentTitle ? ` · ${r.tournamentTitle}` : ''}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="small muted">Команда пока не записана ни в один режим текущего сезона.</p>
                )}
                <Link href="/modes" className="link-arrow" style={{ marginTop: 10, display: 'inline-flex' }}>Режимы и расписание →</Link>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
