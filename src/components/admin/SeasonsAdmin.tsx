'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarRange, Loader2, RotateCcw, Trophy } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

interface Props {
  current: { id: number; name: string; startsAt: string; endsAt: string } | null;
  archives: Array<{ seasonId: number; name: string; slug: string; startsAt: string; endsAt: string; archivedAt: string; champion: string | null; topPlayer: string | null; teams: number }>;
  totalMatches: number;
  totalPlayers: number;
}

export function SeasonsAdmin({ current, archives, totalMatches, totalPlayers }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function rollover() {
    setBusy(true);
    setError('');
    setSuccess('');
    const res = await apiCall('/api/admin/season/rollover', 'POST');
    setBusy(false);
    setConfirm(false);
    if (!res.ok) { setError(res.error); return; }
    setSuccess(String(res.data.message ?? 'Сезон завершён, новый запущен.'));
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {error && <div className="alert alert--error" role="alert"><span>{error}</span></div>}
      {success && <div className="alert alert--success" role="status"><span>{success}</span></div>}

      <div className="admin-card">
        <div className="admin-card__title"><CalendarRange size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Текущий сезон</div>
        {current ? (
          <>
            <div className="display" style={{ fontSize: '1.7rem', marginBottom: 4 }}>{current.name}</div>
            <div className="small muted" style={{ marginBottom: 12 }}>{formatDate(current.startsAt)} — {formatDate(current.endsAt)} · сыграно матчей в пересчёте: {totalMatches} · игроков в рейтинге: {totalPlayers}</div>
            <div className="alert alert--info" style={{ marginBottom: 12 }}>
              <AlertTriangle size={18} aria-hidden="true" />
              <span>
                Завершение сезона <strong>необратимо</strong>: рейтинг пересчитывается, снимок таблиц сохраняется в архив и «Зал славы», топ-3 команд и игроков получают трофеи,
                записи в режимы и дедлайны обновляются, после чего автоматически стартует новый сезон на 3 месяца с обнулёнными очками.
              </span>
            </div>
            {!confirm ? (
              <button type="button" className="btn btn-danger" onClick={() => setConfirm(true)}><RotateCcw size={16} aria-hidden="true" /> Завершить сезон и запустить новый</button>
            ) : (
              <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
                <div style={{ fontWeight: 600, color: 'var(--silver-50)', marginBottom: 6 }}>Точно завершить «{current.name}» досрочно?</div>
                <p className="small muted" style={{ marginBottom: 10 }}>Текущие даты сезона зафиксируются моментом архивации. Игроки и команды получат награды по текущим таблицам.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-danger" onClick={rollover} disabled={busy}>{busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <RotateCcw size={15} aria-hidden="true" />} Да, архивировать и запустить новый сезон</button>
                  <button type="button" className="btn btn-outline" onClick={() => setConfirm(false)} disabled={busy}>Отмена</button>
                </div>
              </div>
            )}
            <p className="hint" style={{ marginTop: 12 }}>
              Автоматически сезон завершается при наступлении даты окончания — при любом заходе на сайт или по расписанию через <code>POST /api/cron/season</code> с секретом <code>CRON_SECRET</code> (или командой <code>npm run season:rollover</code>).
            </p>
          </>
        ) : (
          <p className="small muted">Активного сезона нет. Кнопка ниже создаст новый сезон.</p>
        )}
      </div>

      <div className="admin-card">
        <div className="admin-card__title"><Trophy size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Архив сезонов и зал славы <span className="tag tag--silver">{archives.length}</span></div>
        {archives.length === 0 ? (
          <p className="small muted">Архив пуст. После завершения первого сезона здесь появятся чемпионы и итоговые таблицы.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Сезон</th><th>Период</th><th>Архивирован</th><th>Чемпион</th><th>Лучший игрок</th><th className="num">Команд</th><th>Таблицы</th></tr></thead>
              <tbody>
                {archives.map((a) => (
                  <tr key={a.seasonId}>
                    <td className="strong">{a.name}</td>
                    <td className="nowrap small">{formatDate(a.startsAt)} — {formatDate(a.endsAt)}</td>
                    <td className="nowrap small">{formatDate(a.archivedAt)}</td>
                    <td>{a.champion ?? '—'}</td>
                    <td>{a.topPlayer ?? '—'}</td>
                    <td className="num">{a.teams}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <a href={`/top?season=${a.slug}&tab=teams`} className="btn btn-ghost btn-sm" target="_blank">Команды</a>
                        <a href={`/top?season=${a.slug}&tab=players`} className="btn btn-ghost btn-sm" target="_blank">Игроки</a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
