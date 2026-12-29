import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, Search, Trophy, Users, Shield } from 'lucide-react';
import { getLeaderboardData } from '@/lib/data';
import { firstParam, type SearchParams } from '@/lib/api';
import { cn, formatDate, POSITION_SHORT } from '@/lib/format';
import { Avatar } from '@/components/Avatar';

export const metadata: Metadata = {
  title: 'Топы игроков и команд',
  description: 'Рейтинг игроков и команд футбольной лиги «ТАЙМ ВРЕСТ»: очки, голы, ассисты, трофеи, фильтр по сезону и архиву.',
};

function hrefWith(base: Record<string, string>, patch: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  const merged = { ...base, ...patch };
  for (const [k, v] of Object.entries(merged)) {
    if (v === undefined || v === null || v === '' || v === 'all' || (k === 'page' && v === 1) || (k === 'sort' && v === 'points')) continue;
    sp.set(k, String(v));
  }
  const q = sp.toString();
  return q ? `/top?${q}` : '/top';
}

function SeasonSelect({ seasons, currentSlug, tab, sort, q }: { seasons: Array<{ slug: string; name: string; status: string }>; currentSlug: string; tab: string; sort: string; q: string }) {
  return (
    <form method="GET" action="/top" className="flex flex-wrap items-end gap-2" style={{ flex: '1 1 300px' }}>
      <input type="hidden" name="tab" value={tab} />
      {sort !== 'points' && <input type="hidden" name="sort" value={sort} />}
      {q && <input type="hidden" name="q" value={q} />}
      <div className="field" style={{ flex: '0 1 230px' }}>
        <label className="label" htmlFor="season-select">Сезон</label>
        <select id="season-select" name="season" className="select" defaultValue={currentSlug}>
          {seasons.map((s) => (
            <option key={s.slug} value={s.slug}>{s.name}{s.status === 'archived' ? ' (архив)' : ' (текущий)'}</option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn btn-outline">Показать</button>
    </form>
  );
}

export default async function TopPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const tab = firstParam(sp.tab, 'players') === 'teams' ? 'teams' : 'players';
  const seasonParam = firstParam(sp.season, '');
  const q = firstParam(sp.q, '').slice(0, 60);
  const sort = firstParam(sp.sort, 'points');
  const page = Math.max(1, Math.floor(Number(firstParam(sp.page, '1')) || 1));

  const data = getLeaderboardData({ seasonSlug: seasonParam || null, tab, q, sort, page });
  const base = { tab: data.tab, season: data.season.slug, q: data.q, sort: data.sort };
  const currentSeason = data.seasons.find((s) => s.status === 'active');
  const showPodium = data.page === 1 && !data.q && data.sort === 'points';
  const top3Players = showPodium && data.tab === 'players' ? data.players.slice(0, 3) : [];
  const top3Teams = showPodium && data.tab === 'teams' ? data.teams.slice(0, 3) : [];

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Топы</span></div>
          <div className="eyebrow">Рейтинг сезона</div>
          <h1 className="page-head__title">Топы <span className="text-burgundy">лиги</span></h1>
          <p className="page-head__sub">
            Очки начисляются автоматически после каждого матча. Игроки при равенстве очков сортируются по голам, затем по ассистам и меньшему числу матчей;
            команды — по трофеям месячных турниров и разнице мячей.
          </p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="tabs mb-3" role="tablist" aria-label="Игроки или команды">
            <Link href={hrefWith(base, { tab: 'players', sort: 'points', page: 1 })} className={cn('tab', data.tab === 'players' && 'tab--active')} role="tab" aria-selected={data.tab === 'players'}>
              <Users size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 6 }} /> Игроки
            </Link>
            <Link href={hrefWith(base, { tab: 'teams', sort: 'points', page: 1 })} className={cn('tab', data.tab === 'teams' && 'tab--active')} role="tab" aria-selected={data.tab === 'teams'}>
              <Shield size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 6 }} /> Команды
            </Link>
          </div>

          {data.isArchive && (
            <div className="alert alert--warn mb-3">
              <Archive size={18} aria-hidden="true" />
              <span>
                Вы смотрите <strong>архив сезона «{data.season.name}»</strong> ({formatDate(data.season.startsAt)} — {formatDate(data.season.endsAt)}). Таблица зафиксирована на момент архивации.{' '}
                {currentSeason && <Link href={`/top?tab=${data.tab}`} style={{ textDecoration: 'underline' }}>Перейти к текущему сезону</Link>}
              </span>
            </div>
          )}

          <div className="card card-pad mb-3">
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <SeasonSelect seasons={data.seasons} currentSlug={data.season.slug} tab={data.tab} sort={data.sort} q={data.q} />
              <form method="GET" action="/top" className="flex items-end gap-2" style={{ flex: '1 1 260px' }}>
                <input type="hidden" name="tab" value={data.tab} />
                <input type="hidden" name="season" value={data.season.slug} />
                {data.sort !== 'points' && <input type="hidden" name="sort" value={data.sort} />}
                <div className="field grow">
                  <label className="label" htmlFor="top-q">Поиск по имени</label>
                  <input id="top-q" name="q" className="input" defaultValue={data.q} placeholder={data.tab === 'players' ? 'Игрок или команда…' : 'Команда или город…'} maxLength={60} />
                </div>
                <button type="submit" className="btn btn-primary"><Search size={16} aria-hidden="true" /> Найти</button>
              </form>
            </div>
            <div className="divider" style={{ margin: '14px 0' }} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="label" style={{ marginRight: 4 }}>Сортировка:</span>
              {(data.tab === 'players'
                ? [['points', 'По очкам'], ['goals', 'По голам'], ['assists', 'По ассистам']]
                : [['points', 'По очкам'], ['goals', 'По забитым мячам'], ['trophies', 'По трофеям']]
              ).map(([value, label]) => (
                <Link key={value} href={hrefWith(base, { sort: value, page: 1 })} className={cn('pill', data.sort === value && 'pill--active')}>{label}</Link>
              ))}
              {data.q && (
                <Link href={hrefWith(base, { q: '', page: 1 })} className="pill" style={{ marginLeft: 'auto' }}>Сбросить поиск «{data.q}» ×</Link>
              )}
              <span className="small muted" style={{ marginLeft: data.q ? 0 : 'auto' }}>Найдено: <strong style={{ color: 'var(--silver-50)' }}>{data.total}</strong></span>
            </div>
          </div>

          {data.tab === 'players' && top3Players.length === 3 && (
            <div className="podium mb-3" aria-label="Призовая тройка игроков">
              {top3Players.map((p) => (
                <Link key={p.playerId} href={`/players/${p.playerId}`} className={cn('podium-card', `podium-card--${p.rank}`)}>
                  <div className="podium-card__rank">{p.rank}</div>
                  <Avatar name={p.name} src={p.avatarUrl} size={p.rank === 1 ? 'lg' : 'md'} className="podium-card__avatar" />
                  <div className="podium-card__name">{p.name}</div>
                  <div className="podium-card__sub">{p.teamName ?? 'Свободный агент'} · {p.goals} Г · {p.assists} А</div>
                  <div className="podium-card__points">{p.points}<small>ОЧКОВ</small></div>
                </Link>
              ))}
            </div>
          )}

          {data.tab === 'teams' && top3Teams.length === 3 && (
            <div className="podium mb-3" aria-label="Призовая тройка команд">
              {top3Teams.map((t) => (
                <Link key={t.teamId} href={`/teams/${t.teamId}`} className={cn('podium-card', `podium-card--${t.rank}`)}>
                  <div className="podium-card__rank">{t.rank}</div>
                  {t.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.logoUrl} alt={`Герб команды ${t.name}`} width={t.rank === 1 ? 92 : 72} height={t.rank === 1 ? 100 : 79} style={{ margin: '0 auto 8px', objectFit: 'contain' }} />
                  ) : <Trophy size={36} style={{ margin: '0 auto 8px', color: 'var(--silver-400)' }} aria-hidden="true" />}
                  <div className="podium-card__name">{t.name}</div>
                  <div className="podium-card__sub">{t.city ?? '—'} · {t.trophies} тр. · {t.goalsFor} мячей</div>
                  <div className="podium-card__points">{t.points}<small>ОЧКОВ</small></div>
                </Link>
              ))}
            </div>
          )}

          {data.total === 0 ? (
            <div className="empty-state">
              <b>{data.q ? 'Ничего не найдено' : 'Рейтинг пока пуст'}</b>
              <span>{data.q ? 'Попробуйте изменить запрос или выбрать другой сезон.' : data.isArchive ? 'В этом архиве нет данных.' : 'Первые очки появятся после стартовых матчей сезона. Следите за расписанием в разделе «Режимы».'}</span>
            </div>
          ) : data.tab === 'players' ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num">#</th>
                    <th>Игрок</th>
                    <th className="num">И</th>
                    <th className="num">Г</th>
                    <th className="num">А</th>
                    <th className="num">MVP</th>
                    <th className="num">Сух.</th>
                    <th className="num">Очки</th>
                  </tr>
                </thead>
                <tbody>
                  {data.players.map((p) => (
                    <tr key={p.playerId}>
                      <td className="num"><span className={cn('rank-badge', p.rank === 1 && 'rank-badge--1', p.rank === 2 && 'rank-badge--2', p.rank === 3 && 'rank-badge--3')}>{p.rank}</span></td>
                      <td>
                        <Link href={`/players/${p.playerId}`} className="cell-player">
                          <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                          <span>
                            <span style={{ display: 'block' }}>{p.name}</span>
                            <span className="tiny dim" style={{ fontWeight: 400 }}>{POSITION_SHORT[p.position] ?? p.position}{p.teamName ? ` · ${p.teamName}` : ' · свободный агент'}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="num">{p.matches}</td>
                      <td className="num strong">{p.goals}</td>
                      <td className="num">{p.assists}</td>
                      <td className="num">{p.mvp}</td>
                      <td className="num">{p.cleanSheets}</td>
                      <td className="num"><span className="display" style={{ fontSize: '1.3rem', fontWeight: 700 }}>{p.points}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num">#</th>
                    <th>Команда</th>
                    <th className="num">И</th>
                    <th className="num">В</th>
                    <th className="num">Н</th>
                    <th className="num">П</th>
                    <th className="num">Мячи</th>
                    <th className="num">Трофеи</th>
                    <th className="num">Очки</th>
                  </tr>
                </thead>
                <tbody>
                  {data.teams.map((t) => (
                    <tr key={t.teamId}>
                      <td className="num"><span className={cn('rank-badge', t.rank === 1 && 'rank-badge--1', t.rank === 2 && 'rank-badge--2', t.rank === 3 && 'rank-badge--3')}>{t.rank}</span></td>
                      <td>
                        <Link href={`/teams/${t.teamId}`} className="cell-team">
                          {t.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={t.logoUrl} alt="" width={30} height={33} loading="lazy" />
                          ) : null}
                          <span>
                            <span style={{ display: 'block' }}>{t.name}</span>
                            <span className="tiny dim" style={{ fontWeight: 400 }}>{t.city ?? '—'}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="num">{t.matches}</td>
                      <td className="num">{t.wins}</td>
                      <td className="num">{t.draws}</td>
                      <td className="num">{t.losses}</td>
                      <td className="num nowrap">{t.goalsFor}–{t.goalsAgainst}</td>
                      <td className="num">{t.trophies > 0 ? <span className="tag tag--amber" style={{ fontSize: '0.68rem' }}><Trophy size={11} aria-hidden="true" /> {t.trophies}</span> : '—'}</td>
                      <td className="num"><span className="display" style={{ fontSize: '1.3rem', fontWeight: 700 }}>{t.points}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.totalPages > 1 && (
            <nav className="pagination" aria-label="Страницы рейтинга">
              {data.page > 1 ? <Link href={hrefWith(base, { page: data.page - 1 })}>← Назад</Link> : <span className="is-disabled">← Назад</span>}
              {Array.from({ length: data.totalPages }, (_, i) => i + 1).map((p) => (
                p === data.page ? <span key={p} className="is-active" aria-current="page">{p}</span> : <Link key={p} href={hrefWith(base, { page: p })}>{p}</Link>
              ))}
              {data.page < data.totalPages ? <Link href={hrefWith(base, { page: data.page + 1 })}>Вперёд →</Link> : <span className="is-disabled">Вперёд →</span>}
            </nav>
          )}

          <p className="tiny dim" style={{ marginTop: 18 }}>
            Страница {data.page} из {data.totalPages} · Сезон: {data.season.name}{data.isArchive ? ' (архив)' : ' (текущий)'} ·{' '}
            <Link href="/rules#scoring" style={{ textDecoration: 'underline' }}>Как начисляются очки</Link>
          </p>
        </div>
      </section>
    </>
  );
}
