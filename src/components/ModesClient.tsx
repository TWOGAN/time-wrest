'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowRight, CheckCircle2, Clock, Loader2, Lock, Shield, Swords, Trophy, Users, X, XCircle,
} from 'lucide-react';
import type { ModesPageData, ModeCard } from '@/lib/data';
import type { ChallengeTeamOption, TeamChallengeView } from '@/lib/challenge-types';
import { CHALLENGE_STATUS_LABELS } from '@/lib/challenge-types';
import { cn, formatDateTime, formatDateTimeShort, plural } from '@/lib/format';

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
}

const MODE_ACCENTS = ['var(--blue-300)', 'var(--burgundy-300)', 'var(--silver-200)'];

function actionLabel(mode: ModeCard): string {
  if (mode.slug === 'tournament') return 'Подать заявку';
  return 'Записаться в режим';
}

export function ModesClient({ data, viewer }: Props) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [override, setOverride] = useState<{ slug: string; registrationId: number } | null>(null);

  useEffect(() => {
    setMounted(true);
    const hash = window.location.hash.replace('#', '');
    if (hash && data.modes.some((m) => m.slug === hash)) {
      setOpenSlug(hash);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeMode = openSlug ? data.modes.find((m) => m.slug === openSlug) ?? null : null;

  useEffect(() => {
    if (!activeMode) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeModal(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMode?.slug]);

  function openModal(slug: string) {
    setNotice(null);
    setBusy(false);
    setChallengeBusy(false);
    setOpenSlug(slug);
  }

  async function sendChallenge(mode: ModeCard, toTeamId: number, message: string): Promise<boolean> {
    setChallengeBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modeSlug: mode.slug, toTeamId, message: message.trim() || null }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setNotice({ type: 'error', text: json.error ?? 'Не удалось отправить вызов.' }); return false; }
      setNotice({ type: 'success', text: json.message ?? 'Вызов отправлен.' });
      router.refresh();
      return true;
    } catch {
      setNotice({ type: 'error', text: 'Сеть недоступна. Попробуйте ещё раз.' });
      return false;
    } finally {
      setChallengeBusy(false);
    }
  }

  async function cancelChallengeById(id: number) {
    if (!window.confirm('Отменить вызов? Соперник получит уведомление в командной почте.')) return;
    setChallengeBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/challenges/${id}/cancel`, { method: 'POST' });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setNotice({ type: 'error', text: json.error ?? 'Не удалось отменить вызов.' }); return; }
      setNotice({ type: 'success', text: json.message ?? 'Вызов отменён.' });
      router.refresh();
    } catch {
      setNotice({ type: 'error', text: 'Сеть недоступна. Попробуйте ещё раз.' });
    } finally {
      setChallengeBusy(false);
    }
  }

  function closeModal() {
    setOpenSlug(null);
    setNotice(null);
  }

  async function register(mode: ModeCard) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modeSlug: mode.slug }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string; registrationId?: number };
      if (!res.ok) { setNotice({ type: 'error', text: json.error ?? 'Не удалось записать команду.' }); return; }
      if (json.registrationId) setOverride({ slug: mode.slug, registrationId: json.registrationId });
      setNotice({ type: 'success', text: json.message ?? 'Команда записана.' });
      router.refresh();
    } catch {
      setNotice({ type: 'error', text: 'Сеть недоступна. Попробуйте ещё раз.' });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(mode: ModeCard, registrationId: number) {
    if (!window.confirm('Отменить запись команды?')) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/registrations/${registrationId}`, { method: 'DELETE' });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setNotice({ type: 'error', text: json.error ?? 'Не удалось отменить запись.' }); return; }
      setOverride(null);
      setNotice({ type: 'success', text: json.message ?? 'Запись отменена.' });
      router.refresh();
    } catch {
      setNotice({ type: 'error', text: 'Сеть недоступна. Попробуйте ещё раз.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mode-tiles">
        {data.modes.map((m, i) => (
          <button
            key={m.id}
            id={m.slug}
            type="button"
            className="card card--cut card-pad card-hover mode-tile"
            onClick={() => openModal(m.slug)}
            aria-haspopup="dialog"
          >
            <span className="mode-tile__num" aria-hidden="true">0{i + 1}</span>
            <span className="mode-tile__body">
              <span className="display mode-tile__name">{m.name}</span>
              {m.tagline && <span className="mode-tile__tagline" style={{ color: MODE_ACCENTS[i % MODE_ACCENTS.length] }}>{m.tagline}</span>}
            </span>
            <span className="mode-tile__go" aria-hidden="true"><ArrowRight size={22} /></span>
          </button>
        ))}
      </div>

      {activeMode && mounted && createPortal(
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mode-modal-title">
            <button type="button" className="modal__close" onClick={closeModal} aria-label="Закрыть окно">
              <X size={18} aria-hidden="true" />
            </button>

            <ModeModalContent
              mode={activeMode}
              viewer={viewer}
              busy={busy}
              challengeBusy={challengeBusy}
              notice={notice}
              seasonActive={data.seasonActive}
              challengeTeams={data.challengeTeams}
              challenges={data.myChallenges.filter((c) => c.modeSlug === activeMode.slug)}
              registrationId={
                activeMode.registrations.find((r) => r.teamId === viewer.teamId)?.registrationId
                ?? (override?.slug === activeMode.slug ? override.registrationId : null)
              }
              onRegister={() => register(activeMode)}
              onCancel={(id) => cancel(activeMode, id)}
              onChallenge={(toTeamId, message) => sendChallenge(activeMode, toTeamId, message)}
              onCancelChallenge={(id) => cancelChallengeById(id)}
            />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function ModeModalContent({ mode, viewer, busy, challengeBusy, notice, seasonActive, challengeTeams, challenges, registrationId, onRegister, onCancel, onChallenge, onCancelChallenge }: {
  mode: ModeCard;
  viewer: Viewer;
  busy: boolean;
  challengeBusy: boolean;
  notice: { type: 'success' | 'error'; text: string } | null;
  seasonActive: boolean;
  challengeTeams: ChallengeTeamOption[];
  challenges: TeamChallengeView[];
  registrationId: number | null;
  onRegister: () => void;
  onCancel: (id: number) => void;
  onChallenge: (toTeamId: number, message: string) => Promise<boolean>;
  onCancelChallenge: (id: number) => void;
}) {
  const accent = MODE_ACCENTS[Math.max(0, ['game', 'rating', 'tournament'].indexOf(mode.slug)) % MODE_ACCENTS.length];
  const label = actionLabel(mode);
  const limit = mode.slug === 'tournament' && mode.openTournament ? mode.openTournament.slotLimit : mode.slotLimit;
  const slotCount = mode.registrations.length;
  const deadlinePassed = !mode.registrationDeadline || new Date(mode.registrationDeadline).getTime() < Date.now();
  const full = slotCount >= limit;

  let body: React.ReactNode;

  if (registrationId != null) {
    body = (
      <>
        <div className="alert alert--success" style={{ marginBottom: 12 }}>
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>Команда{viewer.teamName ? <> <strong>{viewer.teamName}</strong></> : ''} записана.</span>
        </div>
        {viewer.isCaptain ? (
          <button type="button" className="btn btn-outline btn-block" onClick={() => onCancel(registrationId)} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />} Отменить запись
          </button>
        ) : (
          <p className="small muted">Отменить запись может только капитан команды.</p>
        )}
      </>
    );
  } else if (!viewer.authenticated) {
    body = (
      <>
        <Link href="/login?next=/modes" className="btn btn-primary btn-block btn-lg">{label} <ArrowRight size={17} aria-hidden="true" /></Link>
        <p className="hint" style={{ marginTop: 8 }}>Войдите как капитан команды.</p>
      </>
    );
  } else if (!viewer.hasPlayer) {
    body = (
      <>
        <Link href="/account?tab=team" className="btn btn-primary btn-block btn-lg">{label} <ArrowRight size={17} aria-hidden="true" /></Link>
        <p className="hint" style={{ marginTop: 8 }}>Сначала активируйте игровой профиль.</p>
      </>
    );
  } else if (!viewer.teamId) {
    body = (
      <>
        <Link href="/account?tab=team" className="btn btn-primary btn-block btn-lg">{label} <ArrowRight size={17} aria-hidden="true" /></Link>
        <p className="hint" style={{ marginTop: 8 }}>Сначала создайте команду или вступите в неё.</p>
      </>
    );
  } else {
    let reason: string | null = null;
    if (!viewer.isCaptain) reason = `Запись доступна только капитану команды${viewer.teamName ? ` «${viewer.teamName}»` : ''}.`;
    else if (mode.slug === 'tournament' && !mode.openTournament) reason = 'Сейчас нет открытой записи на турнир.';
    else if (viewer.rosterCount < 6) reason = `В команде ${viewer.rosterCount} ${plural(viewer.rosterCount, 'игрок', 'игрока', 'игроков')} — нужно минимум 6.`;
    else if (!seasonActive) reason = 'Сезон ещё не запущен администратором — запись откроется после старта сезона.';
    else if (deadlinePassed) reason = 'Дедлайн записи прошёл.';
    else if (full) reason = 'Свободные слоты закончились.';
    else if (!mode.canRegister) reason = 'Запись в этот режим сейчас недоступна.';

    if (reason) {
      body = (
        <>
          <button type="button" className="btn btn-primary btn-block btn-lg" disabled>{label}</button>
          <p className="hint" style={{ marginTop: 8 }}>{reason}</p>
        </>
      );
    } else {
      body = (
        <>
          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={onRegister} disabled={busy}>
            {busy ? <Loader2 size={17} className="spin" aria-hidden="true" /> : mode.slug === 'tournament' ? <Trophy size={17} aria-hidden="true" /> : <Shield size={17} aria-hidden="true" />} {label}
          </button>
          {viewer.teamName && (
            <p className="hint" style={{ marginTop: 8 }}>Команда «{viewer.teamName}» · состав {viewer.rosterCount}/8</p>
          )}
        </>
      );
    }
  }

  return (
    <>
      <div className="eyebrow">Режим</div>
      <h2 id="mode-modal-title" className="modal__title" style={{ marginTop: 8 }}>{mode.name}</h2>
      {mode.tagline && <div className="mode-card__tagline" style={{ color: accent, marginBottom: 10 }}>{mode.tagline}</div>}
      <p style={{ fontSize: '0.93rem', color: 'var(--silver-200)', marginBottom: 14 }}>{mode.description}</p>

      {mode.slug === 'tournament' && mode.openTournament && (
        <div className="card card--graphite card-pad" style={{ padding: '0.85rem 0.95rem', marginBottom: 14 }}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="tag tag--burgundy"><Trophy size={12} aria-hidden="true" /> {mode.openTournament.title}</span>
            <span className="tiny dim">{slotCount} / {limit} команд</span>
          </div>
          <div className={cn('slot-meter', 'mt-2', full && 'is-full')} aria-hidden="true">
            <i style={{ width: `${Math.min(100, (slotCount / Math.max(1, limit)) * 100)}%` }} />
          </div>
          <div className="tiny dim" style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.9rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Lock size={12} aria-hidden="true" /> Дедлайн: <strong style={{ color: 'var(--silver-50)' }}>{formatDateTime(mode.openTournament.registrationDeadline)}</strong></span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Users size={12} aria-hidden="true" /> Свободно {plural(Math.max(0, limit - slotCount), 'слот', 'слота', 'слотов')}</span>
          </div>
        </div>
      )}

      {mode.slug !== 'tournament' && mode.registrationDeadline && (
        <div className="tiny dim" style={{ marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.9rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Clock size={12} aria-hidden="true" /> Дедлайн записи: <strong style={{ color: 'var(--silver-50)' }}>{formatDateTime(mode.registrationDeadline)}</strong></span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Users size={12} aria-hidden="true" /> Свободно {plural(Math.max(0, limit - slotCount), 'слот', 'слота', 'слотов')}</span>
        </div>
      )}

      {notice && (
        <div className={`alert ${notice.type === 'success' ? 'alert--success' : 'alert--error'}`} role="status" style={{ marginBottom: 12 }}>
          {notice.type === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}
          <span>{notice.text}</span>
        </div>
      )}

      {body}

      {mode.slug !== 'tournament' && (
        <ChallengeSection
          mode={mode}
          viewer={viewer}
          seasonActive={seasonActive}
          teams={challengeTeams}
          challenges={challenges}
          busy={challengeBusy}
          onSend={onChallenge}
          onCancel={onCancelChallenge}
        />
      )}
    </>
  );
}

function ChallengeSection({ mode, viewer, seasonActive, teams, challenges, busy, onSend, onCancel }: {
  mode: ModeCard;
  viewer: Viewer;
  seasonActive: boolean;
  teams: ChallengeTeamOption[];
  challenges: TeamChallengeView[];
  busy: boolean;
  onSend: (toTeamId: number, message: string) => Promise<boolean>;
  onCancel: (id: number) => void;
}) {
  const [opponentId, setOpponentId] = useState('');
  const [message, setMessage] = useState('');
  const [localError, setLocalError] = useState('');

  const ownTeamId = viewer.teamId;
  const available = viewer.authenticated && viewer.hasPlayer && !!ownTeamId && viewer.isCaptain && seasonActive && viewer.rosterCount >= 6 && teams.length > 0;
  const pendingOutgoing = challenges.filter((c) => c.status === 'pending' && c.fromTeamId === ownTeamId);
  const pendingIncoming = challenges.filter((c) => c.status === 'pending' && c.toTeamId === ownTeamId);

  let hint = '';
  if (!viewer.authenticated) hint = 'Войдите как капитан команды, чтобы бросить вызов.';
  else if (!viewer.hasPlayer) hint = 'Сначала активируйте игровой профиль.';
  else if (!viewer.teamId) hint = 'Сначала создайте команду или вступите в неё.';
  else if (!viewer.isCaptain) hint = `Бросить вызов может только капитан команды${viewer.teamName ? ` «${viewer.teamName}»` : ''}.`;
  else if (!seasonActive) hint = 'Сезон ещё не запущен администратором — вызовы откроются после старта сезона.';
  else if (viewer.rosterCount < 6) hint = `В команде ${viewer.rosterCount} ${plural(viewer.rosterCount, 'игрок', 'игрока', 'игроков')} — для вызова нужно минимум 6 игроков (основа 6 + 2 запасных).`;
  else if (teams.length === 0) hint = 'Пока нет других команд, которым можно бросить вызов.';

  async function submit() {
    const id = Number(opponentId);
    if (!id) { setLocalError('Выберите команду, которой хотите бросить вызов.'); return; }
    setLocalError('');
    const ok = await onSend(id, message);
    if (ok) { setOpponentId(''); setMessage(''); }
  }

  return (
    <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }} data-testid="challenge-section">
      <div className="eyebrow">Вызов команде</div>
      <p className="small muted" style={{ margin: '8px 0 12px' }}>
        Бросьте вызов любой команде лиги на матч в режиме «{mode.name}». Соперник получит сообщение в командной почте
        (её видят все игроки команды) и сможет принять вызов или отклонить его с указанием причины — ответ придёт в вашу командную почту.
      </p>

      {pendingIncoming.length > 0 && (
        <div className="alert alert--info" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
          <Swords size={16} aria-hidden="true" />
          <span>
            Вашей команде {pendingIncoming.length === 1 ? 'бросили вызов' : 'бросили вызовы'}: {pendingIncoming.map((c) => `«${c.fromTeamName}»`).join(', ')}.
            {viewer.isCaptain ? ' Ответьте в командной почте.' : ' Ответит капитан команды в командной почте.'}
          </span>
          <Link href="/account?tab=mail" className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }}>Почта команды</Link>
        </div>
      )}

      {available ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="field">
            <label className="label" htmlFor={`challenge-opponent-${mode.slug}`}>Кому бросить вызов</label>
            <select
              id={`challenge-opponent-${mode.slug}`}
              className="select"
              value={opponentId}
              onChange={(e) => { setOpponentId(e.target.value); setLocalError(''); }}
              disabled={busy}
              aria-invalid={!!localError}
            >
              <option value="">Выберите команду…</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.city ? ` · ${t.city}` : ''} (состав {t.rosterCount}/6)
                </option>
              ))}
            </select>
            {localError && <span className="error-text">{localError}</span>}
          </div>
          <div className="field">
            <label className="label" htmlFor={`challenge-message-${mode.slug}`}>Сообщение сопернику (необязательно)</label>
            <textarea
              id={`challenge-message-${mode.slug}`}
              className="textarea"
              style={{ minHeight: 64 }}
              placeholder="Например: готовы сыграть в эту субботу после 19:00"
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={busy}
            />
          </div>
          <button type="button" className="btn btn-primary btn-block" onClick={() => void submit()} disabled={busy || !opponentId} data-testid="challenge-submit">
            {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Swords size={16} aria-hidden="true" />} Бросить вызов
          </button>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-outline btn-block" disabled data-testid="challenge-submit">
            <Swords size={16} aria-hidden="true" /> Бросить вызов
          </button>
          {hint && <p className="hint" style={{ marginTop: 8 }}>{hint}</p>}
        </>
      )}

      {pendingOutgoing.length > 0 && (
        <div style={{ marginTop: 14, display: 'grid', gap: 6 }}>
          <div className="label">Ваши исходящие вызовы</div>
          {pendingOutgoing.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 small" style={{ padding: '8px 10px', border: '1px solid var(--border)' }}>
              <span style={{ flex: '1 1 170px', minWidth: 0 }}>
                Ждём ответа от «{c.toTeamName}» · {formatDateTimeShort(c.createdAt)}
              </span>
              <span className="tag tag--amber">{CHALLENGE_STATUS_LABELS[c.status]}</span>
              {c.canCancel && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onCancel(c.id)} disabled={busy}>
                  Отменить вызов
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
