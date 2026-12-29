import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Calendar, Crown, Medal, Trophy } from 'lucide-react';
import { getArchiveList, getCurrentSeason, getActiveTeamStandings } from '@/lib/season';
import { formatDate, monthName, cn } from '@/lib/format';
import { Avatar } from '@/components/Avatar';

export const metadata: Metadata = {
  title: 'Зал славы и архив сезонов',
  description: 'Архив прошлых сезонов футбольной лиги «ТАЙМ ВРЕСТ»: чемпионы, призёры, лучшие игроки и обладатели кубков. Итоги сезонов сохраняются перед обнулением очков.',
};

export default function HallOfFamePage() {
  const archives = getArchiveList();
  const current = getCurrentSeason();
  const currentTeams = current ? getActiveTeamStandings(current.id) : [];

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Зал славы</span></div>
          <div className="eyebrow">История лиги</div>
          <h1 className="page-head__title">Зал <span className="text-burgundy">славы</span></h1>
          <p className="page-head__sub">
            Каждый сезон длится три месяца. Перед обнулением очков итоги навсегда сохраняются здесь: чемпионы, призёры, лучшие игроки
            и обладатели месячных кубков. Победители получают награды и трофеи.
          </p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          {current && (
            <div className="card card--cut card-pad mb-3" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', background: 'linear-gradient(110deg, rgba(16,42,82,.75), rgba(8,21,43,.92))' }}>
              <div>
                <div className="eyebrow">Сезон идёт прямо сейчас</div>
                <h2 className="display" style={{ fontSize: 'clamp(1.6rem, 3.4vw, 2.4rem)', margin: '6px 0 4px' }}>{current.name}</h2>
                <div className="small muted" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Calendar size={15} aria-hidden="true" /> {formatDate(current.startsAt)} — {formatDate(current.endsAt)}
                  {currentTeams[0] && <> · Лидер: <strong style={{ color: 'var(--silver-50)' }}>{currentTeams[0].name}</strong> ({currentTeams[0].points} очков)</>}
                </div>
              </div>
              <Link href={`/top?season=${current.slug}`} className="btn btn-primary">Таблицы сезона <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          )}

          {archives.length === 0 ? (
            <div className="empty-state">
              <Trophy size={34} aria-hidden="true" style={{ margin: '0 auto 10px', color: 'var(--silver-400)' }} />
              <b>Архив пока пуст</b>
              <span>Первый сезон ещё идёт. Как только он завершится, итоги и чемпионы появятся здесь навсегда.</span>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 'clamp(18px, 2.6vw, 28px)' }}>
              {archives.map(({ season, archivedAt, snapshot }) => {
                const champion = snapshot.awards.teams[0];
                return (
                  <article key={season.id} className="card card--cut card-pad" style={{ padding: 'clamp(20px, 3vw, 34px)' }}>
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                      <div>
                        <div className="eyebrow"><Trophy size={14} aria-hidden="true" /> Архив сезона</div>
                        <h2 className="display" style={{ fontSize: 'clamp(2rem, 4.4vw, 3.2rem)', margin: '6px 0 4px' }}>{season.name}</h2>
                        <div className="small muted">Период: {formatDate(season.startsAt)} — {formatDate(season.endsAt)} · Архивирован {formatDate(archivedAt)}</div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/top?season=${season.slug}&tab=teams`} className="btn btn-outline btn-sm">Таблица команд</Link>
                        <Link href={`/top?season=${season.slug}&tab=players`} className="btn btn-outline btn-sm">Таблица игроков</Link>
                      </div>
                    </div>

                    {champion && (
                      <div className="card card-pad mb-3" style={{ background: 'linear-gradient(110deg, rgba(163,19,47,.3), rgba(11,29,58,.9) 60%)', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
                        {champion.logoUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={champion.logoUrl} alt={`Герб команды ${champion.name}`} width={86} height={94} style={{ objectFit: 'contain' }} />
                        )}
                        <div style={{ flex: 1, minWidth: 200 }}>
                          <div className="tag tag--burgundy"><Crown size={12} aria-hidden="true" /> Чемпион сезона</div>
                          <Link href={`/teams/${champion.teamId}`} className="display" style={{ display: 'block', fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)', color: 'var(--silver-50)', marginTop: 6 }}>{champion.name}</Link>
                          <div className="small muted">{champion.city ?? '—'} · {champion.wins} побед, {champion.draws} ничьих, {champion.losses} поражений · мячи {champion.goalsFor}–{champion.goalsAgainst}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="display" style={{ fontSize: 'clamp(2.2rem, 5vw, 3.4rem)', fontWeight: 700, lineHeight: 1 }}>{champion.points}</div>
                          <div className="tiny dim uppercase" style={{ letterSpacing: '0.12em' }}>очков за сезон</div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-2">
                      <div>
                        <h3 style={{ fontSize: '1.15rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Medal size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Команды-призёры</h3>
                        <div className="table-wrap">
                          <table className="data-table data-table--compact" style={{ minWidth: 0 }}>
                            <thead><tr><th className="num">#</th><th>Команда</th><th className="num">И</th><th className="num">Очки</th></tr></thead>
                            <tbody>
                              {snapshot.awards.teams.map((t) => (
                                <tr key={t.teamId}>
                                  <td className="num"><span className={cn('rank-badge', t.rank === 1 && 'rank-badge--1', t.rank === 2 && 'rank-badge--2', t.rank === 3 && 'rank-badge--3')}>{t.rank}</span></td>
                                  <td><Link href={`/teams/${t.teamId}`} className="cell-team">{t.logoUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={t.logoUrl} alt="" width={24} height={26} loading="lazy" />
                                  )}{t.name}</Link></td>
                                  <td className="num">{t.matches}</td>
                                  <td className="num strong">{t.points}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.15rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Crown size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Лучшие игроки</h3>
                        <div className="table-wrap">
                          <table className="data-table data-table--compact" style={{ minWidth: 0 }}>
                            <thead><tr><th className="num">#</th><th>Игрок</th><th className="num">Г</th><th className="num">А</th><th className="num">Очки</th></tr></thead>
                            <tbody>
                              {snapshot.awards.players.map((p) => (
                                <tr key={p.playerId}>
                                  <td className="num"><span className={cn('rank-badge', p.rank === 1 && 'rank-badge--1', p.rank === 2 && 'rank-badge--2', p.rank === 3 && 'rank-badge--3')}>{p.rank}</span></td>
                                  <td><Link href={`/players/${p.playerId}`} className="cell-player"><Avatar name={p.name} src={p.avatarUrl} size="xs" /><span>{p.name}<span className="tiny dim" style={{ display: 'block', fontWeight: 400 }}>{p.teamName ?? '—'}</span></span></Link></td>
                                  <td className="num">{p.goals}</td>
                                  <td className="num">{p.assists}</td>
                                  <td className="num strong">{p.points}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    {snapshot.tournaments.length > 0 && (
                      <div style={{ marginTop: '1.2rem' }}>
                        <h3 style={{ fontSize: '1.15rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><Trophy size={17} aria-hidden="true" style={{ color: 'var(--silver-300)' }} /> Обладатели кубков</h3>
                        <div className="grid grid-3">
                          {snapshot.tournaments.map((t) => {
                            const winner = t.results.find((r) => r.place === 1);
                            const runnerUp = t.results.find((r) => r.place === 2);
                            const third = t.results.find((r) => r.place === 3);
                            return (
                              <div key={t.id} className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
                                <div className="tiny dim uppercase" style={{ letterSpacing: '0.12em' }}>{monthName(t.month)}</div>
                                <div className="display" style={{ fontSize: '1.15rem', margin: '4px 0 8px' }}>{t.title}</div>
                                {winner ? (
                                  <>
                                    <div className="small"><strong style={{ color: 'var(--amber-400)' }}>1.</strong> {winner.teamName}</div>
                                    {runnerUp && <div className="small muted"><strong>2.</strong> {runnerUp.teamName}</div>}
                                    {third && <div className="small muted"><strong>3.</strong> {third.teamName}</div>}
                                  </>
                                ) : <span className="small muted">Итоги не внесены</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
