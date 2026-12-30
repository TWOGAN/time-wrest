import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Calendar, Crown, Medal, Shield, Star, Target } from 'lucide-react';
import { getPlayerProfile } from '@/lib/data';
import { getSessionUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { formatDate, formatDateTimeShort, cn, POSITIONS } from '@/lib/format';
import { SponsorTiles } from '@/components/SponsorTiles';
import { AdminPlayerQuickEdit } from '@/components/admin/AdminPlayerQuickEdit';
import { PlayerCard } from '@/components/PlayerCard';
import { LikeButton } from '@/components/LikeButton';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = getPlayerProfile(Number(id));
  if (!data) return { title: 'Игрок не найден' };
  return {
    title: `${data.player.name} — игрок${data.team ? ` команды «${data.team.name}»` : ''}`,
    description: `Профиль игрока ${data.player.name} в лиге «TIME WREST»: карточка игрока, очки, голы, ассисты, матчи, трофеи, место в рейтинге и спонсоры.`,
  };
}

function formatRate(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const data = getPlayerProfile(Number(id), user?.id);
  if (!data) notFound();
  const canEdit = hasPermission(user, 'teams.manage');
  const { player, team, rating, sponsors, trophies, recentMatches, season, archiveHistory, likes } = data;

  const matches = rating.matches;
  const goalContribPerMatch = matches > 0 ? (rating.goals + rating.assists) / matches : 0;
  const winPct = matches > 0 ? Math.round((rating.wins / matches) * 100) : 0;

  return (
    <>
      <section className="player-showcase">
        <div className="container">
          <div className="breadcrumbs">
            <Link href="/">Главная</Link><span className="sep">/</span><Link href="/top?tab=players">Игроки</Link><span className="sep">/</span><span>{player.name}</span>
          </div>

          <div className="player-showcase__grid">
            <div className="player-showcase__card">
              <PlayerCard
                name={player.name}
                position={player.position}
                number={player.number}
                avatarUrl={player.avatarUrl}
                teamName={team?.name ?? null}
                teamLogoUrl={team?.logoUrl ?? null}
                isCaptain={!!team?.isCaptain}
                stats={{ ...rating, position: player.position }}
                seasonLabel={season.name}
              />
              <p className="player-card-note">
                OVR — рейтинг карточки сезона: голы, ассисты, очки, победы и MVP. Пересчитывается после каждого матча.
              </p>
            </div>

            <div className="player-showcase__info">
              <div className="eyebrow">Профиль игрока</div>
              <h1 className="player-showcase__name">{player.name}</h1>

              <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 18 }}>
                <span className="tag tag--blue">{POSITIONS[player.position] ?? player.position}</span>
                {player.number != null && <span className="tag tag--silver">#{player.number}</span>}
                {team?.isCaptain && <span className="tag tag--amber"><Crown size={12} aria-hidden="true" /> Капитан</span>}
                {rating.rank && <span className="tag tag--burgundy">#{rating.rank} в рейтинге сезона</span>}
                <span className="tag">В лиге с {formatDate(player.createdAt)}</span>
              </div>

              <div className="player-showcase__team">
                {team ? (
                  <Link href={`/teams/${team.id}`} className="player-showcase__team-link">
                    {team.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={team.logoUrl} alt="" width={30} height={33} style={{ objectFit: 'contain' }} />
                    )}
                    <span>{team.name}{team.city ? ` · ${team.city}` : ''}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="tag tag--dim">Свободный агент · без команды</span>
                )}
                {player.bio && <p className="player-showcase__bio">{player.bio}</p>}
              </div>

              <div className="player-showcase__kpis">
                <div className="player-showcase__kpi">
                  <span>Очки в сезоне</span>
                  <b>{rating.points}</b>
                </div>
                <div className="player-showcase__kpi">
                  <span>Место в рейтинге</span>
                  <b>{rating.rank ? `#${rating.rank}` : '—'}</b>
                  {rating.rank && <small>из {rating.totalPlayers}</small>}
                </div>
                <div className="player-showcase__kpi">
                  <span>Гол + пас за матч</span>
                  <b>{matches > 0 ? formatRate(goalContribPerMatch) : '—'}</b>
                </div>
                <div className="player-showcase__kpi">
                  <span>Процент побед</span>
                  <b>{matches > 0 ? `${winPct}%` : '—'}</b>
                </div>
              </div>

              {canEdit && (
                <div style={{ marginTop: 18 }}>
                  <AdminPlayerQuickEdit
                    player={{ id: player.id, name: player.name, position: player.position, number: player.number, bio: player.bio }}
                  />
                </div>
              )}

              <div className="player-showcase__actions">
                <Link href="/top?tab=players" className="btn btn-outline btn-sm">
                  К таблице игроков <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <LikeButton
                  endpoint={`/api/players/${player.id}/like`}
                  initialLiked={likes.likedByMe}
                  initialCount={likes.count}
                  canLike={!!user}
                  label="Нравится"
                  loginNext={`/players/${player.id}`}
                />
                <Link href="/support?tab=sponsor" className="btn btn-ghost btn-sm">
                  <Star size={15} aria-hidden="true" /> Поддержать игрока
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="section-head section-head--compact">
            <div className="section-head__text">
              <div className="eyebrow">Статистика сезона</div>
              <h2 className="section-title section-title--sm">{season.name}</h2>
            </div>
          </div>

          <div className="stat-grid mb-3">
            <div className="stat-box stat-box--accent"><b>{rating.points}</b><span>Очки</span></div>
            <div className="stat-box stat-box--blue"><b>{rating.rank ? `#${rating.rank}` : '—'}</b><span>Место в рейтинге</span></div>
            <div className="stat-box"><b>{rating.matches}</b><span>Матчей</span></div>
            <div className="stat-box"><b>{rating.goals}</b><span>Голы</span></div>
            <div className="stat-box"><b>{rating.assists}</b><span>Ассисты</span></div>
            <div className="stat-box"><b>{rating.mvp}</b><span>MVP матчей</span></div>
            <div className="stat-box"><b>{rating.cleanSheets}</b><span>Сухих матчей</span></div>
            <div className="stat-box"><b>{rating.trophies}</b><span>Трофеи сезона</span></div>
          </div>
          <p className="tiny dim mb-3">
            В-Н-П в матчах: {rating.wins}–{rating.draws}–{rating.losses} · Карточки: {rating.yellowCards} жёлтых, {rating.redCards} красных
            {rating.matches === 0 && rating.points === 0 && ' · Игрок ещё не выходил на поле в текущем сезоне'}
          </p>

          <div className="grid grid-2-1">
            <div style={{ display: 'grid', gap: 'clamp(16px, 2.2vw, 24px)', alignContent: 'start' }}>
              <div className="card card-pad">
                <h2 style={{ fontSize: '1.45rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Target size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Последние матчи</h2>
                {recentMatches.length > 0 ? (
                  <div className="table-wrap">
                    <table className="data-table data-table--compact" style={{ minWidth: 560 }}>
                      <thead>
                        <tr>
                          <th>Матч</th>
                          <th className="num">Счёт</th>
                          <th className="num">Г</th>
                          <th className="num">А</th>
                          <th className="num">Очки</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentMatches.map((m) => (
                          <tr key={m.matchId}>
                            <td>
                              <Link href={`/matches/${m.matchId}`} style={{ color: 'var(--silver-50)', fontWeight: 600 }}>
                                {team ? team.name : 'Команда'} — {m.opponentName}
                              </Link>
                              <span className="tiny dim" style={{ display: 'block' }}>
                                {formatDateTimeShort(m.playedAt)} · {m.modeName} · {m.isStarter ? 'основа' : 'запас'}
                              </span>
                            </td>
                            <td className="num nowrap">
                              <span className={cn('form-pill', m.result === 'W' && 'form-pill--w', m.result === 'D' && 'form-pill--d', m.result === 'L' && 'form-pill--l')}>{m.result === 'W' ? 'В' : m.result === 'D' ? 'Н' : 'П'}</span>{' '}
                              {m.scoreFor}:{m.scoreAgainst}
                            </td>
                            <td className="num">{m.goals || '—'}</td>
                            <td className="num">{m.assists || '—'}</td>
                            <td className="num strong">{m.points > 0 ? `+${m.points}` : m.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="small muted">В текущем сезоне игрок ещё не выходил на поле.</p>
                )}
              </div>

              {archiveHistory.length > 0 && (
                <div className="card card-pad">
                  <h2 style={{ fontSize: '1.35rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Calendar size={17} aria-hidden="true" style={{ color: 'var(--silver-300)' }} /> История в архивных сезонах</h2>
                  <div className="table-wrap">
                    <table className="data-table data-table--compact" style={{ minWidth: 480 }}>
                      <thead><tr><th>Сезон</th><th>Команда</th><th className="num">Место</th><th className="num">Г</th><th className="num">А</th><th className="num">Очки</th></tr></thead>
                      <tbody>
                        {archiveHistory.map((h) => (
                          <tr key={h.seasonName}>
                            <td className="strong">{h.seasonName}</td>
                            <td>{h.teamName ?? '—'}</td>
                            <td className="num">#{h.rank}</td>
                            <td className="num">{h.goals}</td>
                            <td className="num">{h.assists}</td>
                            <td className="num strong">{h.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <aside style={{ display: 'grid', gap: 'clamp(16px, 2.2vw, 24px)', alignContent: 'start' }}>
              <div className="card card-pad">
                <h2 style={{ fontSize: '1.25rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Star size={17} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Спонсоры игрока</h2>
                {sponsors.length > 0 ? <SponsorTiles sponsors={sponsors} /> : (
                  <p className="small muted">Личных спонсоров пока нет. <Link href="/support?tab=sponsor" style={{ textDecoration: 'underline' }}>Поддержать игрока</Link></p>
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
                  <p className="small muted">Пока без трофеев. Всё впереди — следите за турнирами месяца.</p>
                )}
              </div>

              <div className="card card-pad">
                <h2 style={{ fontSize: '1.25rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}><Shield size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Карьера</h2>
                <ul className="small muted" style={{ display: 'grid', gap: 6, paddingLeft: '1.1em', listStyle: 'disc' }}>
                  <li>{season.name}: {rating.points} очков, {rating.matches} матчей, {rating.goals} голов, {rating.assists} ассистов.</li>
                  <li>Позиция: {POSITIONS[player.position] ?? player.position}{player.number != null ? `, номер #${player.number}` : ''}.</li>
                  {team && <li>Клуб: <Link href={`/teams/${team.id}`} style={{ textDecoration: 'underline' }}>{team.name}</Link>{team.isCaptain ? ' (капитан)' : ''}.</li>}
                </ul>
                <Link href="/top?tab=players" className="link-arrow" style={{ marginTop: 12, display: 'inline-flex' }}>К таблице игроков <ArrowRight size={15} aria-hidden="true" /></Link>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
