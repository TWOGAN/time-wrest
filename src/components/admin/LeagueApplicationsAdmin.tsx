'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Save, Trash2 } from 'lucide-react';
import { apiCall } from '@/components/account/shared';
import { cn, formatDateTimeShort, POSITIONS } from '@/lib/format';
import {
  contactHref,
  LEAGUE_APPLICATION_GOAL_LABELS,
  LEAGUE_APPLICATION_STATUSES,
  LEAGUE_APPLICATION_STATUS_LABELS,
  LEAGUE_APPLICATION_STATUS_TAGS,
  type LeagueApplication,
  type LeagueApplicationStatus,
} from '@/lib/league-applications-shared';

export interface ApplicationCounts {
  all: number;
  new: number;
  in_progress: number;
  accepted: number;
  rejected: number;
}

interface Props {
  applications: LeagueApplication[];
  status: string;
  counts: ApplicationCounts;
}

const SOURCE_LABELS: Record<string, string> = {
  site: 'Форма на сайте (/join)',
};

const ACTION_BUTTONS: Record<LeagueApplicationStatus, Array<{ to: LeagueApplicationStatus; label: string; cls: string }>> = {
  new: [
    { to: 'in_progress', label: 'В работу', cls: 'btn-outline' },
    { to: 'accepted', label: 'Принять', cls: 'btn-primary' },
    { to: 'rejected', label: 'Отклонить', cls: 'btn-danger' },
  ],
  in_progress: [
    { to: 'accepted', label: 'Принять', cls: 'btn-primary' },
    { to: 'rejected', label: 'Отклонить', cls: 'btn-danger' },
    { to: 'new', label: 'В новые', cls: 'btn-ghost' },
  ],
  accepted: [
    { to: 'in_progress', label: 'В работу', cls: 'btn-outline' },
    { to: 'rejected', label: 'Отклонить', cls: 'btn-danger' },
    { to: 'new', label: 'В новые', cls: 'btn-ghost' },
  ],
  rejected: [
    { to: 'in_progress', label: 'В работу', cls: 'btn-outline' },
    { to: 'accepted', label: 'Принять', cls: 'btn-primary' },
    { to: 'new', label: 'В новые', cls: 'btn-ghost' },
  ],
};

export function LeagueApplicationsAdmin({ applications, status, counts }: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>(() =>
    Object.fromEntries(applications.map((a) => [a.id, a.adminNote ?? ''])),
  );

  const filters: Array<{ key: string; label: string; count: number }> = [
    { key: '', label: 'Все', count: counts.all },
    ...LEAGUE_APPLICATION_STATUSES.map((s) => ({
      key: s,
      label: LEAGUE_APPLICATION_STATUS_LABELS[s],
      count: counts[s],
    })),
  ];

  async function save(app: LeagueApplication, nextStatus?: LeagueApplicationStatus) {
    setMsg(null);
    setBusy(`${app.id}-${nextStatus ?? 'note'}`);
    const payload: Record<string, unknown> = { adminNote: notes[app.id] ?? '' };
    if (nextStatus) payload.status = nextStatus;
    const res = await apiCall(`/api/admin/league-applications/${app.id}`, 'PATCH', payload);
    setBusy(null);
    if (!res.ok) {
      setMsg({ type: 'error', text: res.error || 'Не удалось обновить заявку.' });
      return;
    }
    setMsg({ type: 'success', text: String(res.data.message ?? `Заявка №${app.id} обновлена.`) });
    router.refresh();
  }

  async function remove(app: LeagueApplication) {
    if (!window.confirm(`Удалить заявку №${app.id} от «${app.name}»? Действие нельзя отменить.`)) return;
    setMsg(null);
    setBusy(`${app.id}-delete`);
    const res = await apiCall(`/api/admin/league-applications/${app.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) {
      setMsg({ type: 'error', text: res.error || 'Не удалось удалить заявку.' });
      return;
    }
    setMsg({ type: 'success', text: String(res.data.message ?? `Заявка №${app.id} удалена.`) });
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {msg && (
        <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'}`} role="status">
          {msg.type === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}
          <span>{msg.text}</span>
          <button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <Link
            key={f.key || 'all'}
            href={f.key ? `/admin/applications?status=${f.key}` : '/admin/applications'}
            className={cn('pill', status === f.key && 'pill--active')}
          >
            {f.label} <span className="mono" style={{ opacity: 0.75 }}>{f.count}</span>
          </Link>
        ))}
      </div>

      {applications.length === 0 ? (
        <div className="empty-state">
          <b>{status ? 'Заявок с таким статусом нет' : 'Заявок пока нет'}</b>
          Новые заявки с публичной страницы «Вступить в лигу» появятся здесь и придут в ВК администратору.
        </div>
      ) : (
        applications.map((app) => {
          const posLabel = app.position ? (POSITIONS[app.position] ?? app.position) : null;
          const contact = contactHref(app.contact);
          const isBusy = busy !== null && busy.startsWith(`${app.id}-`);
          return (
            <article key={app.id} className="admin-card" data-testid="league-application" data-id={app.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tag">№{app.id}</span>
                <span className={cn('tag', LEAGUE_APPLICATION_STATUS_TAGS[app.status])}>{LEAGUE_APPLICATION_STATUS_LABELS[app.status]}</span>
                <span className="tiny dim">{formatDateTimeShort(app.createdAt)}</span>
                <span className="tag tag--dim">{SOURCE_LABELS[app.source] ?? app.source}</span>
              </div>

              <h2 style={{ fontSize: '1.3rem', margin: '10px 0 8px' }}>{app.name}</h2>

              <div className="grid grid-2" style={{ gap: '6px 18px', marginBottom: 10 }}>
                <div className="small">
                  <span className="dim">Контакт: </span>
                  {contact.href ? (
                    <a
                      href={contact.href}
                      {...(contact.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                      style={{ color: 'var(--silver-50)', textDecoration: 'underline', textUnderlineOffset: 3 }}
                    >
                      {app.contact}
                    </a>
                  ) : (
                    <strong style={{ color: 'var(--silver-50)' }}>{app.contact}</strong>
                  )}
                </div>
                <div className="small">
                  <span className="dim">Email: </span>
                  {app.email ? (
                    <a href={`mailto:${app.email}`} style={{ color: 'var(--silver-50)', textDecoration: 'underline', textUnderlineOffset: 3 }}>{app.email}</a>
                  ) : <span className="dim">не указан</span>}
                </div>
                <div className="small"><span className="dim">Цель: </span><strong style={{ color: 'var(--silver-50)' }}>{LEAGUE_APPLICATION_GOAL_LABELS[app.goal]}</strong></div>
                <div className="small"><span className="dim">Позиция: </span>{posLabel ? <strong style={{ color: 'var(--silver-50)' }}>{posLabel}</strong> : <span className="dim">не указана</span>}</div>
              </div>

              {app.message && (
                <blockquote style={{ margin: '0 0 12px', padding: '10px 14px', borderLeft: '3px solid var(--accent)', background: 'rgba(255,255,255,.03)', color: 'var(--silver-200)', fontSize: '0.9rem', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                  {app.message}
                </blockquote>
              )}

              <div className="field" style={{ marginBottom: 10 }}>
                <label className="label" htmlFor={`app-note-${app.id}`}>Заметка администратора</label>
                <textarea
                  id={`app-note-${app.id}`}
                  className="textarea"
                  style={{ minHeight: 62 }}
                  placeholder="Например: связались, пригласили на тренировку в субботу"
                  maxLength={1000}
                  value={notes[app.id] ?? ''}
                  onChange={(e) => setNotes({ ...notes, [app.id]: e.target.value })}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ACTION_BUTTONS[app.status].map((a) => (
                  <button
                    key={a.to}
                    type="button"
                    className={cn('btn btn-sm', a.cls)}
                    disabled={isBusy}
                    onClick={() => void save(app, a.to)}
                  >
                    {busy === `${app.id}-${a.to}` && <Loader2 size={14} className="spin" aria-hidden="true" />}
                    {a.label}
                  </button>
                ))}
                <button type="button" className="btn btn-ghost btn-sm" disabled={isBusy} onClick={() => void save(app)}>
                  {busy === `${app.id}-note` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
                  Сохранить заметку
                </button>
                {(app.processedAt || app.processedByName) && (
                  <span className="tiny dim" style={{ marginLeft: 'auto' }}>
                    Обработана: {app.processedByName ?? 'администратор'}{app.processedAt ? ` · ${formatDateTimeShort(app.processedAt)}` : ''}
                  </span>
                )}
              </div>
              <div className="flex justify-end" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-ghost btn-sm" style={{ color: '#ff9b9b' }} disabled={isBusy} onClick={() => void remove(app)}>
                  {busy === `${app.id}-delete` ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
                  Удалить
                </button>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
