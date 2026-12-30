'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, CheckCircle2, Inbox, Loader2, Mail, Swords, XCircle } from 'lucide-react';
import type { AccountData } from '@/lib/account-types';
import type { TeamMailItem } from '@/lib/challenge-types';
import { CHALLENGE_STATUS_LABELS, CHALLENGE_STATUS_TAGS } from '@/lib/challenge-types';
import { cn, formatDateTimeShort } from '@/lib/format';
import { apiCall, type Notify } from './shared';

const KIND_ICON: Record<TeamMailItem['kind'], typeof Mail> = {
  challenge: Swords,
  challenge_accepted: CheckCircle2,
  challenge_declined: XCircle,
  challenge_cancelled: XCircle,
  info: Mail,
};

export function TeamMailTab({ data, notify }: { data: AccountData; notify: Notify }) {
  const router = useRouter();
  const team = data.team;
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const markedRef = useRef(false);

  // При открытии вкладки отмечаем почту прочитанной для этого игрока
  useEffect(() => {
    if (!team || markedRef.current || data.teamMailUnread <= 0) return;
    markedRef.current = true;
    void apiCall('/api/team/mail/seen', 'POST', {}).then((res) => {
      if (res.ok) router.refresh();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data.player || !team) {
    return (
      <div className="empty-state">
        <b>Командная почта</b>
        Почта доступна игрокам команды: вступите в команду или создайте свою — и здесь появится общий ящик состава.
      </div>
    );
  }

  async function respond(challengeId: number, action: 'accept' | 'decline') {
    const note = (notes[challengeId] ?? '').trim();
    if (action === 'decline' && note.length < 2) {
      const msg = 'Напишите причину отказа — хотя бы пару слов.';
      setErrors({ ...errors, [challengeId]: msg });
      notify('error', msg);
      return;
    }
    setErrors({ ...errors, [challengeId]: '' });
    setBusy(`${challengeId}-${action}`);
    const res = await apiCall(`/api/challenges/${challengeId}/respond`, 'POST', { action, note: note || null });
    setBusy(null);
    if (!res.ok) {
      const msg = res.fields.note || res.error || 'Не удалось отправить ответ.';
      setErrors({ ...errors, [challengeId]: msg });
      notify('error', msg);
      return;
    }
    notify('success', String(res.data.message ?? 'Ответ отправлен.'));
    router.refresh();
  }

  async function cancelChallenge(challengeId: number) {
    if (!window.confirm('Отменить вызов? Соперник получит уведомление в командной почте.')) return;
    setBusy(`${challengeId}-cancel`);
    const res = await apiCall(`/api/challenges/${challengeId}/cancel`, 'POST', {});
    setBusy(null);
    if (!res.ok) { notify('error', res.error || 'Не удалось отменить вызов.'); return; }
    notify('success', String(res.data.message ?? 'Вызов отменён.'));
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 'clamp(14px, 2vw, 20px)' }}>
      <div className="card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="eyebrow">Общий ящик команды</div>
            <h2 style={{ fontSize: 'clamp(1.4rem, 2.6vw, 1.85rem)', margin: '10px 0 6px', display: 'flex', alignItems: 'center', gap: 9 }}>
              <Mail size={20} aria-hidden="true" style={{ color: 'var(--accent)' }} /> Почта команды «{team.name}»
            </h2>
            <p className="small muted" style={{ margin: 0, maxWidth: 680 }}>
              Один ящик на всех игроков состава: вызовы на матчи, ответы на них и причины отказа видны каждому игроку команды.
              {team.isCaptain ? ' Вы капитан — на входящие вызовы можно ответить прямо здесь.' : ' Отвечать на вызовы может капитан команды.'}
            </p>
          </div>
          <Link href="/modes" className="btn btn-outline btn-sm">Режимы и вызовы <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      </div>

      {data.teamMail.length === 0 ? (
        <div className="empty-state">
          <b>Пока писем нет</b>
          Когда вашей команде бросят вызов на матч в режиме «Игра» или «Рейтинговый» или соперник ответит на ваш вызов — сообщение появится здесь у всех игроков команды.
        </div>
      ) : (
        data.teamMail.map((item) => {
          const ch = item.challenge;
          const Icon = KIND_ICON[item.kind] ?? Mail;
          const pendingIncoming = item.kind === 'challenge' && ch && ch.status === 'pending' && ch.canRespond;
          const pendingOutgoing = item.kind === 'challenge' && ch && ch.status === 'pending' && ch.canCancel;
          const err = ch ? errors[ch.id] : '';
          return (
            <article key={item.id} className="card card-pad" data-testid="team-mail-item" data-kind={item.kind}>
              <div className="flex flex-wrap items-center gap-2">
                <span style={{ display: 'inline-flex', width: 34, height: 34, alignItems: 'center', justifyContent: 'center', background: 'rgba(255,106,26,0.12)', color: 'var(--accent)', flex: 'none' }}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <h3 style={{ fontSize: '1.15rem', margin: 0, flex: '1 1 220px' }}>{item.title}</h3>
                {ch && <span className={cn('tag', CHALLENGE_STATUS_TAGS[ch.status])}>{CHALLENGE_STATUS_LABELS[ch.status]}</span>}
                <span className="tiny dim nowrap">{formatDateTimeShort(item.createdAt)}</span>
              </div>

              {ch && (
                <div className="small muted" style={{ marginTop: 10 }}>
                  Режим: <strong style={{ color: 'var(--silver-50)' }}>{ch.modeName}</strong>
                  {' · '}«{ch.fromTeamName}» → «{ch.toTeamName}»
                  {ch.responseNote && ch.status !== 'pending' && (
                    <> {' · '}<span>{ch.status === 'declined' ? 'Причина' : 'Комментарий'}: <strong style={{ color: 'var(--silver-100)' }}>{ch.responseNote}</strong></span></>
                  )}
                </div>
              )}

              <p className="small" style={{ margin: '10px 0 0', color: 'var(--silver-200)', whiteSpace: 'pre-line', lineHeight: 1.65 }}>{item.body}</p>

              {pendingIncoming && ch && (
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  <div className="field">
                    <label className="label" htmlFor={`challenge-note-${ch.id}`}>Причина отказа или комментарий к ответу</label>
                    <textarea
                      id={`challenge-note-${ch.id}`}
                      className="textarea"
                      style={{ minHeight: 70 }}
                      placeholder="Для отказа причина обязательна. Для принятия можно добавить пожелания по дате и времени."
                      maxLength={600}
                      value={notes[ch.id] ?? ''}
                      onChange={(e) => { setNotes({ ...notes, [ch.id]: e.target.value }); if (errors[ch.id]) setErrors({ ...errors, [ch.id]: '' }); }}
                      aria-invalid={!!err}
                    />
                    {err && <span className="error-text" role="alert"><AlertCircle size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} /> {err}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2" style={{ marginTop: 12 }}>
                    <button type="button" className="btn btn-primary" onClick={() => void respond(ch.id, 'accept')} disabled={busy !== null}>
                      {busy === `${ch.id}-accept` ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <CheckCircle2 size={15} aria-hidden="true" />} Принять вызов
                    </button>
                    <button type="button" className="btn btn-danger" onClick={() => void respond(ch.id, 'decline')} disabled={busy !== null}>
                      {busy === `${ch.id}-decline` ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />} Отклонить вызов
                    </button>
                    <Link href="/modes" className="btn btn-ghost">К режимам</Link>
                  </div>
                </div>
              )}

              {pendingIncoming === false && ch && ch.status === 'pending' && item.kind === 'challenge' && (
                <div className="alert alert--info" style={{ marginTop: 12 }}>
                  <Inbox size={16} aria-hidden="true" />
                  <span>Ответить на вызов может только капитан команды «{ch.toTeamName}».</span>
                </div>
              )}

              {pendingOutgoing && ch && (
                <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 12 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => void cancelChallenge(ch.id)} disabled={busy !== null}>
                    {busy === `${ch.id}-cancel` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <XCircle size={14} aria-hidden="true" />} Отменить вызов
                  </button>
                  <span className="tiny dim">Ответ соперника придёт в этот же ящик.</span>
                </div>
              )}

              {ch && ch.respondedAt && ch.status !== 'pending' && (
                <div className="tiny dim" style={{ marginTop: 10 }}>
                  Ответ: {ch.respondedByName ?? 'капитан команды'} · {formatDateTimeShort(ch.respondedAt)}
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
