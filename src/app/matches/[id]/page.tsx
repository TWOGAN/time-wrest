import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Calendar, MapPin, Play, Star, Target, Trophy } from 'lucide-react';
import { getMatchDetail, type MatchLineupPlayer } from '@/lib/data';
import { formatDateTime, formatSigned, POSITIONS, POSITION_SHORT, cn } from '@/lib/format';
import { Avatar } from '@/components/Avatar';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const m = getMatchDetail(Number(id));
  if (!m) return { title: 'Матч не найден' };
  return {
    title: `${m.home.name} — ${m.away.name}${m.status === 'completed' ? ` · ${m.homeScore}:${m.awayScore}` : ''} · ${m.mode.name}`,
    description: `Матч лиги «ТАЙМ ВРЕСТ» в режиме «${m.mode.name}»: состав, голы, ассисты, MVP и начисленные очки. ${formatDateTime(m.playedAt)}.`,
  };
}

function PointsChips({ breakdown, labels }: { breakdown: Record<string, number>; labels: Record<string, string> }) {
  const entries = Object.entries(breakdown).filter(([, v]) => v !== 0);
  if (entries.length === 0) return <span className="tiny dim">Очки не начислены</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([k, v]) => (
        <span key={k} className="tag" style={{ fontSize: '0.66rem', padding: '0.16rem 0.45rem', color: v > 0 ? 'var(--silver-100)' : '#ff9aa4', borderColor: v > 0 ? 'var(--border)' : 'rgba(255,93,108,.4)' }} title={labels[k] ?? k}>
          {labels[k] ?? k}: <strong>{formatSigned(v)}</strong>
        </span>
      ))}
    </div>
  );
}

function TeamLineup({ side, team, labels }: { side: 'home' | 'away'; team: NonNullable<ReturnType<typeof getMatchDetail>>['home']; labels: Record<string, string> }) {
  const starters = team.players.filter((p) => p.isStarter);
  const subs = team.players.filter((p) => !p.isStarter);
  const renderTable = (players: MatchLineupPlayer[]) => (
    <div className="table-wrap">
      <table className="data-table data-table--compact" style={{ minWidth: 480 }}>
        <thead>
          <tr>
            <th>Игрок</th>
            <th className="num">Г</th>
            <th className="num">А</th>
            <th className="num">Ж</th>
            <th className="num">К</th>
            <th className="num">Очки</th>
          </tr>
        </thead>
        <tbody>
          {players.map((p) => (
            <tr key={p.playerId}>
              <td>
                <Link href={`/players/${p.playerId}`} className="cell-player">
                  <Avatar name={p.name} src={p.avatarUrl} size="xs" />
                  <span>
                    <span>{p.number != null ? `#${p.number} ` : ''}{p.name}</span>
                    <span className="tiny dim" style={{ display: 'block', fontWeight: 400 }}>{POSITIONS[p.position] ?? p.position}{p.breakdown && Object.keys(p.breakdown).length > 0 ? ' · ' : ''}</span>
                    {p.breakdown && Object.keys(p.breakdown).length > 0 && (
                      <span style={{ display: 'block', marginTop: 2 }}>
                        <span className="tiny dim">
                          {Object.entries(p.breakdown).filter(([, v]) => v !== 0).map(([k, v]) => `${labels[k] ?? k} ${formatSigned(v)}`).join(' · ')}
                        </span>
                      </span>
                    )}
                  </span>
                </Link>
              </td>
              <td className="num">{p.goals > 0 ? <strong style={{ color: 'var(--silver-50)' }}>{p.goals}</strong> : '—'}</td>
              <td className="num">{p.assists > 0 ? p.assists : '—'}</td>
              <td className="num">{p.yellow > 0 ? <span style={{ color: 'var(--amber-400)' }}>■ {p.yellow}</span> : '—'}</td>
              <td className="num">{p.red > 0 ? <span style={{ color: 'var(--red-400)' }}>■ {p.red}</span> : '—'}</td>
              <td className="num"><span className="display" style={{ fontSize: '1.1rem', fontWeight: 700 }}>{p.points}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className={cn('card card-pad', side === 'away' && '')}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <Link href={`/teams/${team.id}`} className="cell-team" style={{ fontSize: '1.15rem' }}>
          {team.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={team.logoUrl} alt="" width={36} height={40} />
          )}
          <span className="display" style={{ fontSize: '1.25rem' }}>{team.name}</span>
        </Link>
        <span className="tag tag--silver">+{team.points} очков команде</span>
      </div>
      <div className="mb-2"><PointsChips breakdown={team.breakdown} labels={labels} /></div>
      <div className="label mb-1">Основа</div>
      {starters.length > 0 ? renderTable(starters) : <p className="small muted">Состав не указан.</p>}
      {subs.length > 0 && (
        <>
          <div className="label" style={{ margin: '14px 0 6px' }}>Запасные</div>
          {renderTable(subs)}
        </>
      )}
    </div>
  );
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = getMatchDetail(Number(id));
  if (!m) notFound();
  const completed = m.status === 'completed';
  const scheduled = m.status === 'scheduled';

  return (
    <>
      <section className="page-head" style={{ paddingBottom: 24 }}>
        <div className="container">
          <div className="breadcrumbs">
            <Link href="/">Главная</Link><span className="sep">/</span><Link href="/modes">Режимы</Link><span className="sep">/</span><span>Матч #{m.id}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="tag tag--blue">{m.mode.name}</span>
            {m.tournament && <span className="tag tag--burgundy"><Trophy size={12} aria-hidden="true" /> {m.tournament.title}</span>}
            <span className="tag">{m.season.name}</span>
            {scheduled && <span className="tag tag--amber">Матч запланирован</span>}
          </div>
          <h1 className="page-head__title" style={{ fontSize: 'clamp(1.9rem, 4.6vw, 3.4rem)' }}>{m.home.name} — {m.away.name}</h1>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="card card--cut card-pad" style={{ padding: 'clamp(20px, 3.4vw, 40px)' }}>
            <div className="grid" style={{ gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 'clamp(8px, 2vw, 28px)' }}>
              <Link href={`/teams/${m.home.id}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10, color: 'inherit' }}>
                {m.home.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.home.logoUrl} alt={`Герб команды ${m.home.name}`} width={110} height={120} style={{ objectFit: 'contain', width: 'clamp(70px, 11vw, 116px)', height: 'auto' }} />
                )}
                <span className="display" style={{ fontSize: 'clamp(1.2rem, 2.6vw, 2rem)' }}>{m.home.name}</span>
                <span className="tiny dim">{m.home.city}</span>
              </Link>

              <div style={{ textAlign: 'center' }}>
                {completed ? (
                  <div className="display" style={{ fontSize: 'clamp(2.6rem, 8vw, 5.4rem)', fontWeight: 700, lineHeight: 0.9, whiteSpace: 'nowrap' }}>
                    {m.homeScore}<span style={{ color: 'var(--burgundy-400)', margin: '0 0.12em' }}>:</span>{m.awayScore}
                  </div>
                ) : (
                  <div className="display" style={{ fontSize: 'clamp(1.8rem, 5vw, 3.2rem)', fontWeight: 700, lineHeight: 1 }}>VS</div>
                )}
                <div className="small muted" style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Calendar size={14} aria-hidden="true" /> {formatDateTime(m.playedAt)}</span>
                  {m.venue && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><MapPin size={14} aria-hidden="true" /> {m.venue}</span>}
                </div>
              </div>

              <Link href={`/teams/${m.away.id}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10, color: 'inherit' }}>
                {m.away.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.away.logoUrl} alt={`Герб команды ${m.away.name}`} width={110} height={120} style={{ objectFit: 'contain', width: 'clamp(70px, 11vw, 116px)', height: 'auto' }} />
                )}
                <span className="display" style={{ fontSize: 'clamp(1.2rem, 2.6vw, 2rem)' }}>{m.away.name}</span>
                <span className="tiny dim">{m.away.city}</span>
              </Link>
            </div>

            {completed && m.mvp && (
              <div className="flex flex-wrap items-center justify-center gap-2" style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
                <span className="tag tag--amber" style={{ fontSize: '0.78rem' }}><Star size={13} aria-hidden="true" /> MVP матча</span>
                <Link href={`/players/${m.mvp.playerId}`} className="display" style={{ fontSize: '1.2rem', color: 'var(--silver-50)' }}>{m.mvp.name}</Link>
                <span className="small muted">+ очки в копилку игрока</span>
                {m.videoUrl && (
                  <a href={m.videoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm" style={{ marginLeft: 10 }}>
                    <Play size={15} aria-hidden="true" /> Смотреть матч
                  </a>
                )}
              </div>
            )}
            {!completed && (
              <p className="small muted text-center" style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                {scheduled ? 'Матч ещё не сыгран. Составы, голы и начисленные очки появятся здесь после внесения статистики администратором.' : 'Матч отменён.'}
              </p>
            )}
            {m.note && <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>{m.note}</p>}
          </div>

          {completed && (
            <>
              <div className="grid grid-2 mt-3">
                <TeamLineup side="home" team={m.home} labels={m.ruleLabels} />
                <TeamLineup side="away" team={m.away} labels={m.ruleLabels} />
              </div>

              <div className="card card--graphite card-pad mt-3">
                <div className="flex items-center gap-2 mb-2"><Target size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /><strong style={{ color: 'var(--silver-50)' }}>Как начислены очки</strong></div>
                <div className="grid grid-2" style={{ gap: '0.8rem' }}>
                  <div>
                    <div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)', marginBottom: 6 }}>{m.home.name} — {m.home.points} очк. команде</div>
                    <PointsChips breakdown={m.home.breakdown} labels={m.ruleLabels} />
                  </div>
                  <div>
                    <div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)', marginBottom: 6 }}>{m.away.name} — {m.away.points} очк. команде</div>
                    <PointsChips breakdown={m.away.breakdown} labels={m.ruleLabels} />
                  </div>
                </div>
                {m.mode.slug === 'rating' && (
                  <p className="tiny dim" style={{ marginTop: 12 }}>
                    Рейтинговый матч: победитель получает перенос 5 + 2 × разница мячей (максимум 25) от проигравшего; проигравший не уходит в минус.
                  </p>
                )}
              </div>
            </>
          )}

          <div className="mt-3 flex flex-wrap gap-3">
            <Link href="/modes" className="link-arrow"><ArrowLeft size={15} aria-hidden="true" /> К режимам и расписанию</Link>
            <Link href="/top" className="link-arrow">Таблицы рейтинга</Link>
          </div>
        </div>
      </section>
    </>
  );
}
