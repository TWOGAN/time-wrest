import Link from 'next/link';
import { ArrowRight, Calendar, MapPin, Shield, Sparkles, Swords, UserPlus, Users } from 'lucide-react';
import { getHomeData, getRulesData } from '@/lib/data';
import { formatDateTime, daysLeft, cn, formatSigned } from '@/lib/format';
import { MatchListItem } from '@/components/MatchListItem';
import { SponsorTiles } from '@/components/SponsorTiles';
import { Avatar } from '@/components/Avatar';
import { FaqAccordion, type FaqItem } from '@/components/FaqAccordion';

const HOW_TO_STEPS = [
  {
    title: 'Создай аккаунт',
    text: 'Зарегистрируйся как игрок или болельщик. Для игрового профиля понадобятся имя, дата рождения и согласие с правилами лиги.',
    icon: UserPlus,
  },
  {
    title: 'Собери команду',
    text: 'Капитан приглашает игроков и подтверждает заявки. В заявке до 8 человек: 6 в основе и 2 запасных.',
    icon: Users,
  },
  {
    title: 'Выйди на поле',
    text: 'Капитан записывает команду в «Игру», «Рейтинговый» или турнир месяца. Очки, голы и ассисты сразу попадают в топы.',
    icon: Swords,
  },
] as const;

function buildHomeFaq(map: Record<string, number>): FaqItem[] {
  return [
    {
      q: 'Сколько игроков должно быть в команде?',
      a: 'На поле выходят 6 игроков, ещё двое могут остаться в запасе — в заявке команды от 6 до 8 человек. Один игрок может состоять только в одной команде одновременно.',
    },
    {
      q: 'Как записаться в игровой режим?',
      a: 'Команду записывает капитан в разделе «Режимы»: в составе должно быть не меньше 6 игроков, запись открыта до дедлайна и пока есть свободные слоты. Отменить запись капитан тоже может сам.',
    },
    {
      q: 'Как начисляются очки?',
      a: `За гол игрок получает ${formatSigned(map.goal_player)} очка, за ассист — ${formatSigned(map.assist_player)}. Победа приносит команде ${formatSigned(map.win_team)} очков, а каждому игроку стартовой шестёрки — ещё ${formatSigned(map.win_player)}. За сухой матч вратарь, защитники и команда получают ${formatSigned(map.clean_sheet_player)} очка. Актуальные коэффициенты — в правилах лиги.`,
    },
    {
      q: 'Что такое рейтинговый матч?',
      a: `В рейтинговом режиме очки переходят от проигравшего к победителю: ${map.rating_transfer_base} очков плюс ${map.rating_transfer_per_goal} за каждый мяч разницы, но не больше ${map.rating_transfer_max} за матч. Уйти в минус нельзя, а при ничьей обе команды получают ${formatSigned(map.draw_team)} очка каждая.`,
    },
    {
      q: 'Как считается рейтинг на карточке игрока?',
      a: 'OVR — это рейтинг карточки игрока в текущем сезоне. Он складывается из голов, ассистов, набранных очков, побед, званий MVP и сухих матчей с учётом позиции. Пересчёт идёт автоматически после каждого сыгранного матча.',
    },
  ];
}

export default async function HomePage() {
  const data = getHomeData(null);
  const { season, topPlayers, topTeams, sponsors, upcoming, finished, counts } = data;
  const faqItems = buildHomeFaq(getRulesData().map);
  const nextMatch = upcoming[0] ?? finished[0] ?? null;
  const seasonDays = Math.max(0, daysLeft(season.endsAt));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsOrganization',
    name: 'TIME WREST',
    sport: 'Футбол',
    description: 'Любительская футбольная лига.',
    url: process.env.APP_URL ?? 'http://localhost:3000',
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── HERO ── */}
      <section className="hero hero--home">
        <svg aria-hidden="true" viewBox="0 0 600 600" className="hero__pitch">
          <g fill="none" stroke="#e9e8e3" strokeWidth="1.5">
            <rect x="30" y="30" width="540" height="540" />
            <line x1="300" y1="30" x2="300" y2="570" />
            <circle cx="300" cy="300" r="92" />
            <circle cx="300" cy="300" r="4" fill="#e9e8e3" />
            <rect x="30" y="170" width="90" height="260" />
            <rect x="480" y="170" width="90" height="260" />
            <rect x="30" y="240" width="34" height="120" />
            <rect x="536" y="240" width="34" height="120" />
          </g>
        </svg>

        <div className="container">
          <div className="hero__grid">
            <div className="hero__content">
              <div className="hero__eyebrow">
                <span className="live-dot" aria-hidden="true" />
                Футбольная лига 6×6 · {season.name}
              </div>
              <h1 className="hero__title">
                <span className="hero__title-top">TIME <b>WREST</b></span>
              </h1>
              <p className="hero__lead">
                Три режима, живые очки, переносы в рейтинговых матчах и Кубок каждый месяц.
                Здесь борьба идёт за каждое очко — до последнего тура.
              </p>
              <div className="hero__cta">
                <Link href="/modes" className="btn btn-primary btn-lg">
                  Игровые режимы <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link href="/top" className="btn btn-outline btn-lg">Топы</Link>
                <Link href="/news" className="btn btn-outline btn-lg">Новости</Link>
              </div>
              <div className="hero__stats" aria-label="Лига в цифрах">
                <div className="hero-stat"><b>{counts.teams}</b><span>команд</span></div>
                <div className="hero-stat"><b>{counts.players}</b><span>игроков</span></div>
                <div className="hero-stat"><b>{counts.matches}</b><span>матчей сыграно</span></div>
                <div className="hero-stat"><b>{seasonDays}<small> дн.</small></b><span>до конца сезона</span></div>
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
                  <Link href={`/matches/${nextMatch.id}`} className="btn btn-primary">
                    {nextMatch.status === 'scheduled' ? 'К матчу' : 'Смотреть матч'} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link href="/matches" className="btn btn-outline">Другие матчи</Link>
                </div>
              </aside>
            ) : (
              <aside className="hero-match">
                <div className="hero-match__label">Матчей пока нет</div>
                <div className="hero-match__cta">
                  <Link href="/modes" className="btn btn-primary">Игровые режимы <ArrowRight size={16} aria-hidden="true" /></Link>
                  <Link href="/matches" className="btn btn-outline">Другие матчи</Link>
                </div>
              </aside>
            )}
          </div>
        </div>
      </section>

      {/* ── МАТЧИ ── */}
      <section className="section section--tight">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Расписание</div>
              <h2 className="section-title">Матчи <em>лиги</em></h2>
            </div>
            <Link href="/matches" className="btn btn-outline">Все матчи <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="grid grid-2">
            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 style={{ fontSize: '1.3rem' }}>Ближайшие матчи</h3>
                <span className="tag tag--blue">{upcoming.length}</span>
              </div>
              {upcoming.length > 0 ? upcoming.map((m) => <MatchListItem key={m.id} match={m} />) : (
                <p className="small muted">Запланированных матчей пока нет.</p>
              )}
            </div>
            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 style={{ fontSize: '1.3rem' }}>Последние результаты</h3>
                <span className="tag">{finished.length}</span>
              </div>
              {finished.length > 0 ? finished.map((m) => <MatchListItem key={m.id} match={m} />) : (
                <p className="small muted">Матчей в этом сезоне ещё не было.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── ЛИДЕРЫ ── */}
      <section className="section section--alt">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Рейтинг сезона</div>
              <h2 className="section-title">Лидеры <em>сезона</em></h2>
            </div>
            <Link href="/top" className="btn btn-outline">Все топы <ArrowRight size={16} aria-hidden="true" /></Link>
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
            </div>
          </div>
        </div>
      </section>

      {/* ── КАК ПОПАСТЬ В ИГРУ ── */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Старт в лиге</div>
              <h2 className="section-title">Как попасть <em>в игру</em></h2>
            </div>
            <div className="section-head__aside">
              <span className="bracket-note" aria-hidden="true">01 — 03</span>
              <Link href="/join" className="btn btn-primary">Оставить заявку <ArrowRight size={16} aria-hidden="true" /></Link>
              <Link href="/register?role=player" className="btn btn-outline">Регистрация игрока</Link>
            </div>
          </div>
          <ol className="steps">
            {HOW_TO_STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="step-card">
                  <div className="step-card__top">
                    <span className="step-card__num" aria-hidden="true">{`0${i + 1}`}</span>
                    <span className="step-card__icon" aria-hidden="true"><Icon size={20} /></span>
                  </div>
                  <h3 className="step-card__title">{step.title}</h3>
                  <p className="step-card__text">{step.text}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ── ЧАСТЫЕ ВОПРОСЫ ── */}
      <section className="section section--alt">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Новичкам</div>
              <h2 className="section-title">Частые <em>вопросы</em></h2>
            </div>
            <span className="bracket-note" aria-hidden="true">FAQ</span>
          </div>
          <FaqAccordion items={faqItems} />
          <p className="small muted" style={{ marginTop: 18 }}>
            Не нашли ответ? Полный регламент — в разделе <Link href="/rules" style={{ textDecoration: 'underline' }}>«Правила и очки»</Link>.
          </p>
        </div>
      </section>

      {/* ── СПОНСОРЫ ── */}
      {sponsors.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div className="section-head__text">
                <div className="eyebrow">Партнёры</div>
                <h2 className="section-title">Наши <em>спонсоры</em></h2>
              </div>
              <Link href="/support?tab=sponsor" className="btn btn-outline">Стать спонсором <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <SponsorTiles sponsors={sponsors} />
          </div>
        </section>
      )}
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
