'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowRight, Calendar, CheckCircle2, Clock, Loader2, Lock, Shield, Trophy, Users, XCircle,
} from 'lucide-react';
import type { ModesPageData, ModeCard, TournamentCard } from '@/lib/data';
import { cn, formatDateTime, formatDate, monthName, plural, TOURNAMENT_STATUS_LABELS } from '@/lib/format';
import { MatchListItem } from './MatchListItem';

interface Viewer {
  authenticated: boolean;
  hasPlayer: boolean;
  teamId: number | null;
  teamName: string | null;
  rosterCount: number;
  isCaptain: boolean;
}

interface Props {
  data: ModesPageData;
  viewer: Viewer;
  seasonName: string;
  seasonEndsAt: string;
}

const MODE_ACCENTS = ['var(--blue-300)', 'var(--burgundy-300)', 'var(--silver-200)'];

export function ModesClient({ data, viewer, seasonName, seasonEndsAt }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function register(mode: ModeCard) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modeSlug: mode.slug }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setNotice({ type: 'error', text: json.error ?? 'Не удалось записать команду.' }); return; }
      setNotice({ type: 'success', text: json.message ?? 'Команда записана.' });
      router.refresh();
    } catch {
      setNotice({ type: 'error', text: 'Сеть недоступна. Попробуйте ещё раз.' });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(registrationId: number) {
    if (!window.confirm('Отменить запись команды в этот режим?')) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/registrations/${registrationId}`, { method: 'DELETE' });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setNotice({ type: 'error', text: json.error ?? 'Не удалось отменить запись.' }); return; }
      setNotice({ type: 'success', text: json.message ?? 'Запись отменена.' });
      router.refresh();
    } catch {
      setNotice({ type: 'error', text: 'Сеть недоступна. Попробуйте ещё раз.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {notice && (
        <div className={`alert ${notice.type === 'success' ? 'alert--success' : 'alert--error'} mb-3`} role="status" style={{ position: 'sticky', top: 'calc(var(--header-h) + 10px)', zIndex: 20 }}>
          {notice.type === 'success' ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="link-like" style={{ marginLeft: 'auto', fontSize: '0.8rem' }}>Скрыть</button>
        </div>
      )}

      <div className="card card-pad mb-3" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div className="eyebrow">Сезон в игре</div>
          <div className="display" style={{ fontSize: '1.4rem', marginTop: 4 }}>{seasonName}</div>
          <div className="small muted">Старт сезона — 3 месяца борьбы, затем архив и обнуление очков. До конца сезона: <strong>{formatDate(seasonEndsAt)}</strong>.</div>
        </div>
        {viewer.authenticated ? (
          viewer.teamId ? (
            <div className="tag tag--blue" style={{ fontSize: '0.78rem', padding: '0.5rem 0.8rem' }}>
              <Shield size={14} aria-hidden="true" /> Ваша команда: {viewer.teamName} {viewer.isCaptain ? '· вы капитан' : ''} · состав {viewer.rosterCount}/8
            </div>
          ) : (
            <Link href="/account?tab=team" className="btn btn-outline">Найти команду <ArrowRight size={15} aria-hidden="true" /></Link>
          )
        ) : (
          <Link href="/login?next=/modes" className="btn btn-outline">Войти как капитан <ArrowRight size={15} aria-hidden="true" /></Link>
        )}
      </div>

      <div className="grid" style={{ gap: 'clamp(18px, 2.6vw, 28px)' }}>
        {data.modes.map((m, i) => (
          <ModeSection
            key={m.id}
            mode={m}
            index={i}
            viewer={viewer}
            busy={busy}
            onRegister={() => register(m)}
            onCancel={cancel}
          />
        ))}
      </div>
    </div>
  );
}

function findMyRegistration(mode: ModeCard, teamId: number | null) {
  if (!teamId) return null;
  if (mode.slug === 'tournament') {
    if (!mode.openTournament) return null;
    return mode.openTournament.registered.find((r) => r.teamId === teamId) ?? null;
  }
  return mode.registrations.find((r) => r.teamId === teamId) ?? null;
}

function ModeSection({ mode, index, viewer, busy, onRegister, onCancel }: {
  mode: ModeCard; index: number; viewer: Viewer; busy: boolean; onRegister: () => void; onCancel: (id: number) => void;
}) {
  const regs = mode.slug === 'tournament' && mode.openTournament ? mode.openTournament.registered : mode.registrations;
  const limit = mode.slug === 'tournament' && mode.openTournament ? mode.openTournament.slotLimit : mode.slotLimit;
  const deadline = mode.registrationDeadline;
  const deadlinePassed = !deadline || new Date(deadline).getTime() < Date.now();
  const full = regs.length >= limit;
  const myReg = findMyRegistration(mode, viewer.teamId);
  const accent = MODE_ACCENTS[index % 3];

  let disabledReason: string | null = null;
  if (!mode.isRegistered) {
    if (viewer.rosterCount < 6) disabledReason = `В команде ${viewer.rosterCount} ${plural(viewer.rosterCount, 'игрок', 'игрока', 'игроков')} — нужно минимум 6`;
    else if (mode.slug === 'tournament' && !mode.openTournament) disabledReason = 'Сейчас нет открытой записи на турнир';
    else if (deadlinePassed) disabledReason = 'Дедлайн записи прошёл';
    else if (full) disabledReason = 'Свободные слоты закончились';
  }

  return (
    <section id={mode.slug} className="card card--cut card-pad mode-card" style={{ scrollMarginTop: 'calc(var(--header-h) + 16px)' }}>
      <div className="grid grid-2-1" style={{ gap: 'clamp(18px, 2.6vw, 30px)' }}>
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mode-card__num" aria-hidden="true">0{index + 1}</div>
              <h2 className="mode-card__title" style={{ marginTop: 6 }}>{mode.name}</h2>
              <div className="mode-card__tagline" style={{ color: accent }}>{mode.tagline}</div>
            </div>
            <span className="tag" style={{ borderColor: accent, color: accent }}>{mode.slug === 'rating' ? 'Перенос очков' : mode.slug === 'tournament' ? 'Раз в месяц' : '6 × 6 + 2'}</span>
          </div>
          <p className="muted" style={{ marginTop: '0.9rem', fontSize: '0.95rem' }}>{mode.description}</p>

          <div className="mode-facts">
            <div className="mode-fact"><b><Calendar size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />Расписание</b><span>{mode.schedule ?? 'По расписанию лиги'}</span></div>
            <div className="mode-fact"><b><Lock size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />Дедлайн записи</b><span>{deadline ? formatDateTime(deadline) : '—'}</span></div>
            <div className="mode-fact"><b><Trophy size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />Начисление</b><span style={{ fontWeight: 500, fontSize: '0.82rem' }}>{mode.prizeInfo ?? 'По общим правилам'}</span></div>
          </div>

          {mode.recentMatches.length > 0 && (
            <div style={{ marginTop: '0.8rem' }}>
              <div className="label mb-1">Последние результаты</div>
              <div className="card card--graphite" style={{ padding: '0.3rem 0.9rem' }}>
                {mode.recentMatches.map((mt) => <MatchListItem key={mt.id} match={mt} />)}
              </div>
            </div>
          )}

          {mode.slug === 'tournament' && mode.pastTournaments.length > 0 && (
            <div style={{ marginTop: '1rem' }}>
              <div className="label mb-1">Прошедшие турниры сезона</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {mode.pastTournaments.map((t) => <PastTournament key={t.id} t={t} />)}
              </div>
            </div>
          )}
        </div>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {mode.slug === 'tournament' && mode.openTournament && (
            <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="tag tag--burgundy"><Trophy size={12} aria-hidden="true" /> Открытая запись</span>
                <span className="tiny dim">{monthName(mode.openTournament.month)}</span>
              </div>
              <div className="display" style={{ fontSize: '1.35rem', margin: '8px 0 4px' }}>{mode.openTournament.title}</div>
              {mode.openTournament.description && <p className="tiny muted">{mode.openTournament.description}</p>}
              <div className="tiny" style={{ marginTop: 8 }}>
                Дедлайн: <strong style={{ color: 'var(--silver-50)' }}>{formatDateTime(mode.openTournament.registrationDeadline)}</strong>
              </div>
            </div>
          )}

          <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="label">Записанные команды</span>
              <span className="tag tag--silver" style={{ fontSize: '0.68rem' }}>{regs.length} / {limit}</span>
            </div>
            <div className={cn('slot-meter', full && 'is-full')} aria-hidden="true"><i style={{ width: `${Math.min(100, (regs.length / Math.max(1, limit)) * 100)}%` }} /></div>
            <div className="tiny dim mb-2">{full ? 'Свободных слотов нет' : `Свободно ${plural(limit - regs.length, 'слот', 'слота', 'слотов')}`}</div>
            {regs.length > 0 ? (
              <div className="team-chip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))' }}>
                {regs.map((r) => (
                  <Link key={r.registrationId} href={`/teams/${r.teamId}`} className="team-chip" title={`${r.teamName} · состав ${r.rosterCount}/8`}>
                    {r.teamLogo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.teamLogo} alt="" width={26} height={28} loading="lazy" />
                    )}
                    <span>{r.teamName}</span>
                    {viewer.teamId === r.teamId && <CheckCircle2 size={14} aria-label="Ваша команда" style={{ color: 'var(--green-400)', marginLeft: 'auto', flex: 'none' }} />}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="tiny muted">Пока никто не записался. Самое время стать первым!</p>
            )}
          </div>

          <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
            {myReg ? (
              <>
                <div className="alert alert--success" style={{ marginBottom: 10 }}>
                  <CheckCircle2 size={17} aria-hidden="true" />
                  <span>Команда <strong>{viewer.teamName}</strong> записана{mode.slug === 'tournament' && mode.openTournament ? '' : ' в этот режим'}.</span>
                </div>
                {mode.slug !== 'tournament' || (mode.openTournament && mode.openTournament.status === 'registration') ? (
                  <button type="button" className="btn btn-outline btn-sm btn-block" onClick={() => onCancel(myReg.registrationId)} disabled={busy}>
                    {busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />} Отменить запись
                  </button>
                ) : (
                  <p className="tiny dim">Турнир уже стартовал — отмена записи недоступна.</p>
                )}
              </>
            ) : !viewer.authenticated ? (
              <>
                <div className="small" style={{ marginBottom: 8 }}><Users size={15} aria-hidden="true" style={{ display: 'inline', marginRight: 6 }} />Записывать команду может капитан после входа.</div>
                <Link href="/login?next=/modes" className="btn btn-outline btn-block">Войти в аккаунт <ArrowRight size={15} aria-hidden="true" /></Link>
              </>
            ) : !viewer.hasPlayer ? (
              <>
                <div className="small" style={{ marginBottom: 8 }}>Чтобы создавать команду и записывать её, активируйте игровой профиль.</div>
                <Link href="/account?tab=team" className="btn btn-outline btn-block">Активировать профиль игрока</Link>
              </>
            ) : !viewer.teamId ? (
              <>
                <div className="small" style={{ marginBottom: 8 }}>Вы пока без команды. Создайте свою или вступите в существующую.</div>
                <Link href="/account?tab=team" className="btn btn-outline btn-block">Перейти к команде <ArrowRight size={15} aria-hidden="true" /></Link>
              </>
            ) : !viewer.isCaptain ? (
              <div className="small muted">Ваша команда — <strong style={{ color: 'var(--silver-50)' }}>{viewer.teamName}</strong>. Запись в режимы доступна только капитану.</div>
            ) : (
              <>
                <div className="small" style={{ marginBottom: 8 }}>
                  Капитан команды <strong style={{ color: 'var(--silver-50)' }}>{viewer.teamName}</strong> · состав {viewer.rosterCount}/8
                  {viewer.rosterCount < 6 && <> · <Link href="/account?tab=team" style={{ textDecoration: 'underline' }}>добрать игроков</Link></>}
                </div>
                <button type="button" className="btn btn-primary btn-block" onClick={onRegister} disabled={busy || !mode.canRegister || !!disabledReason}
                  title={disabledReason ?? undefined}>
                  {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Shield size={16} aria-hidden="true" />} Записать команду
                </button>
                {disabledReason && <p className="tiny" style={{ color: 'var(--amber-400)', marginTop: 8 }}>{disabledReason}</p>}
              </>
            )}
            {!deadline && mode.slug !== 'tournament' && <p className="tiny dim" style={{ marginTop: 8 }}>Дедлайн записи не назначен.</p>}
            {mode.slug === 'tournament' && !mode.openTournament && !myReg && (
              <p className="tiny dim" style={{ marginTop: 8 }}>Сейчас нет турнира с открытой записью. Следующий анонс появится в новостях.</p>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

function PastTournament({ t }: { t: TournamentCard }) {
  return (
    <details className="card card--graphite" style={{ padding: '0.7rem 0.9rem' }}>
      <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', listStyle: 'none' }}>
        <Trophy size={15} aria-hidden="true" style={{ color: 'var(--amber-400)' }} />
        <strong style={{ color: 'var(--silver-50)', fontSize: '0.92rem' }}>{t.title}</strong>
        <span className="tag tag--green" style={{ marginLeft: 'auto', fontSize: '0.62rem' }}>{TOURNAMENT_STATUS_LABELS[t.status] ?? t.status}</span>
      </summary>
      <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
        {t.results.length === 0 && <span className="tiny muted">Результаты ещё не внесены.</span>}
        {t.results.map((r) => (
          <div key={r.place} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <span className={cn('rank-badge', r.place === 1 && 'rank-badge--1', r.place === 2 && 'rank-badge--2', r.place === 3 && 'rank-badge--3')}>{r.place}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Link href={`/teams/${r.teamId}`} style={{ fontWeight: 600, color: 'var(--silver-50)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {r.teamLogo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.teamLogo} alt="" width={20} height={22} loading="lazy" />
                )}
                {r.teamName}
              </Link>
              <div className="tiny dim" style={{ marginTop: 2 }}>
                {r.roster.map((p) => p.name).join(', ')}
              </div>
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
