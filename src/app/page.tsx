import Link from 'next/link';
import {
  ArrowRight, Calendar, Crown, Flame, MapPin, Shield, Sparkles, Target, Trophy, Users,
} from 'lucide-react';
import { getHomeData } from '@/lib/data';
import { listModes } from '@/lib/modes';
import { getSessionUser } from '@/lib/auth';
import { formatDateTime, truncate, daysLeft, cn } from '@/lib/format';
import { NewsCard } from '@/components/NewsCard';
import { MatchListItem } from '@/components/MatchListItem';
import { SponsorTiles } from '@/components/SponsorTiles';
import { SupportButton } from '@/components/SupportButton';
import { Avatar } from '@/components/Avatar';

export default async function HomePage() {
  const user = await getSessionUser();
  const data = getHomeData(user?.id);
  const modes = listModes();
  const { season, news, topPlayers, topTeams, sponsors, upcoming, finished, tournamentsOpen, counts } = data;
  const nextMatch = upcoming[0] ?? finished[0] ?? null;
  const openTournament = tournamentsOpen[0] ?? null;
  const seasonDays = Math.max(0, daysLeft(season.endsAt));

  const modeNumbers = ['01', '02', '03'];
  const modeAccent = ['var(--blue-400)', 'var(--burgundy-300)', 'var(--silver-200)'];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsOrganization',
    name: 'ТАЙМ ВРЕСТ',
    alternateName: 'Футбольная лига «Тайм Врест» — Время борьбы',
    sport: 'Футбол 6×6',
    description: 'Любительская футбольная лига формата 6 на 6 с двумя запасными: рейтинг, турниры, новости и спонсорство.',
    url: process.env.APP_URL ?? 'http://localhost:3000',
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── HERO ── */}
      <section className="hero">
        <div className="hero__watermark" aria-hidden="true">6×6</div>
        <svg aria-hidden="true" viewBox="0 0 600 600" style={{ position: 'absolute', right: '-120px', top: '40px', width: 'min(52vw, 640px)', opacity: 0.16, pointerEvents: 'none' }}>
          <g fill="none" stroke="#cfd9e6" strokeWidth="2">
            <rect x="30" y="30" width="540" height="540" rx="6" />
            <line x1="300" y1="30" x2="300" y2="570" />
            <circle cx="300" cy="300" r="92" />
            <circle cx="300" cy="300" r="4" fill="#cfd9e6" />
            <rect x="30" y="170" width="90" height="260" />
            <rect x="510" y="170" width="90" height="260" />
            <rect x="30" y="240" width="34" height="120" />
            <rect x="566" y="240" width="34" height="120" />
          </g>
        </svg>

        <div className="container">
          <div className="hero__grid">
            <div>
              <div className="hero__eyebrow">
                <span className="live-dot" aria-hidden="true" />
                Футбольная лига 6×6 · {season.name}
              </div>
              <h1 className="hero__title">
                <span className="hero__title-top">ТАЙМ ВРЕСТ</span>
                <span className="hero__title-bottom">Время борьбы</span>
              </h1>
              <p className="hero__lead">
                Шесть на шесть, два запасных и ни одного лишнего человека в заявке. Три режима, живые очки,
                переносы в рейтинговых матчах и Кубок каждый месяц. Здесь борьба идёт за каждое очко — до последнего тура.
              </p>
              <div className="hero__cta">
                <Link href="/top" className="btn btn-primary btn-lg">
                  Смотреть топы <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link href={user ? '/account?tab=team' : '/register?role=player'} className="btn btn-outline btn-lg">
                  {user ? 'Моя команда' : 'Стать игроком'}
                </Link>
              </div>
              <div className="hero__stats" aria-label="Лига в цифрах">
                <div className="hero-stat"><b>{counts.teams}</b><span>команд</span></div>
                <div className="hero-stat"><b>{counts.players}</b><span>игроков</span></div>
                <div className="hero-stat"><b>3</b><span>режима</span></div>
                <div className="hero-stat"><b>{seasonDays}<small style={{ fontSize: '0.55em', fontWeight: 500 }}> дн.</small></b><span>до конца сезона</span></div>
              </div>
            </div>

            {nextMatch ? (
              <aside className="hero-match" aria-label={nextMatch.status === 'scheduled' ? 'Ближайший матч' : 'Матч тура'}>
                <div className="hero-match__top">
                  <span className="hero-match__label">{nextMatch.status === 'scheduled' ? 'Ближайший матч' : 'Матч тура'}</span>
                  <span className={cn('tag', nextMatch.status === 'scheduled' ? 'tag--blue' : 'tag--burgundy')}>{nextMatch.modeName}</span>
                </div>
                <div className="hero-match__teams">
                  <div className="hero-match__team">
                    {nextMatch.home.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={nextMatch.home.logoUrl} alt={`Герб команды ${nextMatch.home.name}`} width={96} height={105} />
                    )}
                    <b>{nextMatch.home.name}</b>
                  </div>
                  <div className="hero-match__vs">
                    {nextMatch.status === 'scheduled' ? (
                      <><span>VS</span><small>{formatDateTime(nextMatch.playedAt).split(', ')[1] ?? ''}</small></>
                    ) : (
                      <><span>{nextMatch.homeScore}:{nextMatch.awayScore}</span><small>итог</small></>
                    )}
                  </div>
                  <div className="hero-match__team">
                    {nextMatch.away.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={nextMatch.away.logoUrl} alt={`Герб команды ${nextMatch.away.name}`} width={96} height={105} />
                    )}
                    <b>{nextMatch.away.name}</b>
                  </div>
                </div>
                <div className="hero-match__meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={15} aria-hidden="true" /> <strong>{formatDateTime(nextMatch.playedAt)}</strong>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={15} aria-hidden="true" /> Арена 6×6
                  </span>
                </div>
                <div className="hero-match__cta">
                  <Link href={`/matches/${nextMatch.id}`} className="btn btn-silver">
                    {nextMatch.status === 'scheduled' ? 'Карточка матча' : 'Смотреть матч'} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link href="/modes" className="btn btn-outline">Все режимы</Link>
                </div>
              </aside>
            ) : (
              <aside className="hero-match">
                <div className="hero-match__label">Сезон только начался</div>
                <h3 className="display" style={{ fontSize: '2rem', margin: '0.6rem 0' }}>Запишись первым</h3>
                <p className="muted small">Создай команду, собери минимум 6 игроков и выбери режим — первые матчи появятся в расписании совсем скоро.</p>
                <div className="hero-match__cta"><Link href="/register?role=player" className="btn btn-primary">Регистрация игрока</Link></div>
              </aside>
            )}
          </div>
        </div>

        <div className="hero__ticker">
          <div className="ticker" aria-hidden="true">
            {[0, 1].map((dup) => (
              <div className="ticker__track" key={dup}>
                {['6 на 6 + 2 запасных', 'Сезон = 3 месяца', 'Гол +3 · Ассист +2 · MVP +3', 'Победа: +5 команде, +3 основе', 'Рейтинговый матч: перенос до 25 очков', 'Кубок каждый месяц', 'Топ-3 сезона — награды и трофеи'].map((t) => (
                  <span className="ticker__item" key={t}><i />{t}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── НОВОСТИ ── */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Инфоповоды</div>
              <h2 className="section-title">Последние <em>новости</em> лиги</h2>
              <p className="section-sub">Анонсы матчей, итоги туров, ссылки на записи игр и всё, чем живёт «ТАЙМ ВРЕСТ».</p>
            </div>
            <Link href="/news" className="btn btn-outline">Все новости <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          {news.length > 0 ? (
            <div className="grid grid-3">
              {news.map((post) => <NewsCard key={post.id} post={post} canLike={!!user} />)}
            </div>
          ) : (
            <div className="empty-state"><b>Новостей пока нет</b>Следите за анонсами — первый пост появится совсем скоро.</div>
          )}
        </div>
      </section>

      {/* ── ТОПЫ ── */}
      <section className="section section--alt">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Рейтинг сезона</div>
              <h2 className="section-title">Топы <em>игроков</em> и команд</h2>
              <p className="section-sub">Очки пересчитываются автоматически после каждого матча. При равенстве очков — тай-брейк по голам, ассистам и количеству игр.</p>
            </div>
            <Link href="/top" className="btn btn-outline">Полные таблицы <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="grid grid-2">
            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 style={{ fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={19} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Лучшие игроки</h3>
                <span className="tag tag--blue">Очки</span>
              </div>
              {topPlayers.length > 0 ? (
                <div className="mini-list">
                  {topPlayers.map((p) => (
                    <Link key={p.playerId} href={`/players/${p.playerId}`} className="mini-row">
                      <span className={cn('rank-badge', p.rank === 1 && 'rank-badge--1', p.rank === 2 && 'rank-badge--2', p.rank === 3 && 'rank-badge--3')}>{p.rank}</span>
                      <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                      <span className="mini-row__main">
                        <span className="mini-row__name">{p.name}</span>
                        <span className="mini-row__sub">{p.teamName ?? 'Свободный агент'} · {p.goals} {pluralGoals(p.goals)} · {p.assists} {pluralAssists(p.assists)}</span>
                      </span>
                      <span className="mini-row__pts">{p.points}<small>очков</small></span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="empty-state"><b>Рейтинг пуст</b>Первые очки появятся после стартовых матчей сезона.</div>
              )}
              <Link href="/top?tab=players" className="link-arrow mt-2" style={{ display: 'inline-flex' }}>Весь рейтинг игроков <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>

            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 style={{ fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: 8 }}><Shield size={19} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Лучшие команды</h3>
                <span className="tag tag--burgundy">Очки</span>
              </div>
              {topTeams.length > 0 ? (
                <div className="mini-list">
                  {topTeams.map((t) => (
                    <Link key={t.teamId} href={`/teams/${t.teamId}`} className="mini-row">
                      <span className={cn('rank-badge', t.rank === 1 && 'rank-badge--1', t.rank === 2 && 'rank-badge--2', t.rank === 3 && 'rank-badge--3')}>{t.rank}</span>
                      {t.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={t.logoUrl} alt="" width={38} height={42} style={{ objectFit: 'contain', flex: 'none' }} loading="lazy" />
                      ) : <span style={{ width: 38 }} />}
                      <span className="mini-row__main">
                        <span className="mini-row__name">{t.name}</span>
                        <span className="mini-row__sub">{t.city ?? '—'} · {t.wins}В {t.draws}Н {t.losses}П{t.trophies > 0 ? ` · ${t.trophies} ${pluralTrophies(t.trophies)}` : ''}</span>
                      </span>
                      <span className="mini-row__pts">{t.points}<small>очков</small></span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="empty-state"><b>Рейтинг пуст</b>Команды появятся в топе после первых сыгранных матчей.</div>
              )}
              <Link href="/top?tab=teams" className="link-arrow mt-2" style={{ display: 'inline-flex' }}>Весь рейтинг команд <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── РЕЖИМЫ ── */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Игровые режимы</div>
              <h2 className="section-title">Три способа <em>бороться</em></h2>
              <p className="section-sub">Капитан выбирает режим и записывает команду. В каждом — свои правила начисления очков и свой накал.</p>
            </div>
            <Link href="/modes" className="btn btn-outline">Все режимы <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="grid grid-3">
            {modes.map((m, i) => (
              <Link key={m.id} href={`/modes#${m.slug}`} className="card card-pad card-hover mode-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', color: 'inherit' }}>
                <div className="flex items-start justify-between gap-2">
                  <span className="mode-card__num" aria-hidden="true">{modeNumbers[i] ?? `0${i + 1}`}</span>
                  <span className="tag" style={{ color: modeAccent[i % 3], borderColor: 'var(--border-strong)' }}>{m.slotLimit} слотов</span>
                </div>
                <div>
                  <h3 className="display" style={{ fontSize: '2rem', fontWeight: 700 }}>{m.name}</h3>
                  <div className="mode-card__tagline" style={{ color: 'var(--burgundy-300)' }}>{m.tagline}</div>
                </div>
                <p className="small muted" style={{ flex: 1 }}>{truncate(m.description, 150)}</p>
                <span className="link-arrow">Описание и запись <ArrowRight size={15} aria-hidden="true" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── КУБОК / РАСПИСАНИЕ ── */}
      <section className="section section--tight">
        <div className="container">
          {openTournament && (
            <div className="card card--cut card-pad mb-3" style={{ background: 'linear-gradient(115deg, rgba(163,19,47,0.32), rgba(11,29,58,0.92) 55%)', display: 'flex', flexWrap: 'wrap', gap: '1.2rem', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ flex: '1 1 340px' }}>
                <div className="eyebrow"><Trophy size={14} aria-hidden="true" /> Кубок месяца · запись открыта</div>
                <h3 className="display" style={{ fontSize: 'clamp(1.9rem, 4vw, 3rem)', marginTop: '0.45rem' }}>{openTournament.title}</h3>
                <p className="small muted" style={{ marginTop: '0.4rem', maxWidth: 560 }}>
                  Плей-офф в один день. Призёры получают очки в общий зачёт: команды +100/+60/+30, игроки +10/+6/+3, чемпион — трофей.
                </p>
                <div style={{ maxWidth: 420, marginTop: '0.8rem' }}>
                  <div className="flex items-center justify-between small">
                    <span>Записано команд: <strong>{openTournament.registered} из {openTournament.slotLimit}</strong></span>
                    <span className="text-burgundy">до {formatDateTime(openTournament.registrationDeadline).split(',')[0]}</span>
                  </div>
                  <div className={cn('slot-meter', openTournament.registered >= openTournament.slotLimit && 'is-full')}>
                    <i style={{ width: `${Math.min(100, (openTournament.registered / openTournament.slotLimit) * 100)}%` }} />
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-2" style={{ flex: '0 0 auto' }}>
                <Link href="/modes#tournament" className="btn btn-primary btn-lg">Записать команду <ArrowRight size={17} aria-hidden="true" /></Link>
                <Link href="/rules#tournament" className="link-arrow" style={{ justifyContent: 'center' }}>Правила турнира</Link>
              </div>
            </div>
          )}

          <div className="grid grid-2">
            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: 8 }}><Flame size={18} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Ближайшие матчи</h3>
                <span className="tag tag--blue">Расписание</span>
              </div>
              {upcoming.length > 0 ? upcoming.map((m) => <MatchListItem key={m.id} match={m} />) : (
                <p className="small muted">Запланированных матчей пока нет — они появятся после жеребьёвки и записей команд.</p>
              )}
            </div>
            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: 8 }}><Target size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Последние результаты</h3>
                <span className="tag">Сезон</span>
              </div>
              {finished.length > 0 ? finished.map((m) => <MatchListItem key={m.id} match={m} />) : (
                <p className="small muted">Матчей в этом сезоне ещё не было.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── КАК ЭТО РАБОТАЕТ ── */}
      <section className="section section--graphite">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Как попасть в игру</div>
              <h2 className="section-title">От заявки до <em>первого матча</em></h2>
            </div>
          </div>
          <div className="grid grid-3">
            {[
              { icon: Users, num: '01', title: 'Регистрируйся', text: 'Создай аккаунт игрока или болельщика. Игрок получает спортивный профиль: позиция, номер, статистика и место в рейтинге.' },
              { icon: Shield, num: '02', title: 'Создай команду или вступи', text: 'Капитан создаёт команду и собирает состав: основа 6 + 2 запасных. Игрок без команды подаёт заявку или принимает приглашение.' },
              { icon: Trophy, num: '03', title: 'Играй и набирай очки', text: 'Капитан записывает команду в режим. После матча статистика попадает в систему — очки и место в топе пересчитываются автоматически.' },
            ].map((s) => (
              <div key={s.num} className="card card-pad card-hover">
                <div className="flex items-center justify-between mb-2">
                  <span style={{ display: 'inline-flex', width: 46, height: 46, alignItems: 'center', justifyContent: 'center', background: 'rgba(47,111,237,0.16)', color: 'var(--blue-300)' }}>
                    <s.icon size={22} aria-hidden="true" />
                  </span>
                  <span className="display text-outline" style={{ fontSize: '2rem' }}>{s.num}</span>
                </div>
                <h3 style={{ fontSize: '1.4rem', marginBottom: '0.4rem' }}>{s.title}</h3>
                <p className="small muted">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 card card-pad" style={{ background: 'linear-gradient(110deg, rgba(16,42,82,0.7), rgba(8,21,43,0.9))' }}>
            <div>
              <h3 style={{ fontSize: '1.5rem' }}>Готов выйти на поле?</h3>
              <p className="small muted" style={{ marginTop: 4 }}>Регистрация занимает минуту. Игроки — бесплатно; для несовершеннолетних нужно согласие родителей.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/register?role=player" className="btn btn-primary">Стать игроком</Link>
              <Link href="/register?role=guest" className="btn btn-outline">Я болельщик</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── СПОНСОРЫ ── */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Наши спонсоры</div>
              <h2 className="section-title">Бренды, которые <em>с нами</em></h2>
              <p className="section-sub">Спонсоры поддерживают команды и игроков лиги. Логотип компании или фото частного лица появляется на странице команды или игрока.</p>
            </div>
            <Link href="/support?tab=sponsor" className="btn btn-outline">Стать спонсором <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          {sponsors.length > 0 ? <SponsorTiles sponsors={sponsors} /> : (
            <div className="empty-state"><b>Спонсоров пока нет</b>Станьте первым партнёром лиги — расскажем о вас на всех страницах.</div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-3 card card-pad">
            <div className="flex items-center gap-3">
              <Crown size={22} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} />
              <div>
                <b style={{ color: 'var(--silver-50)' }}>Хотите поддержать лигу без привязки к команде?</b>
                <div className="small muted">Разовый донат идёт на судейство, трансляции и инвентарь. Чек придёт на почту.</div>
              </div>
            </div>
            <SupportButton label="Донат или спонсорство" />
          </div>
        </div>
      </section>

    </>
  );
}

function pluralGoals(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'гол';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'гола';
  return 'голов';
}

function pluralAssists(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'ассист';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'ассиста';
  return 'ассистов';
}

function pluralTrophies(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'трофей';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'трофея';
  return 'трофеев';
}
