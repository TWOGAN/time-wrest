'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarRange, Loader2, Play, RotateCcw, Trophy } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

interface Props {
  active: { id: number; name: string; startsAt: string; endsAt: string } | null;
  upcoming: { id: number; name: string } | null;
  archives: Array<{ seasonId: number; name: string; slug: string; startsAt: string; endsAt: string; archivedAt: string; champion: string | null; topPlayer: string | null; teams: number }>;
  totalMatches: number;
  totalPlayers: number;
}

export function SeasonsAdmin({ active, upcoming, archives, totalMatches, totalPlayers }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function startSeason() {
    setBusy(true);
    setError('');
    setSuccess('');
    const res = await apiCall('/api/admin/season/start', 'POST', upcoming ? { seasonId: upcoming.id } : {});
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    setSuccess(String(res.data.message ?? 'Сезон запущен.'));
    router.refresh();
  }

  async function rollover() {
    setBusy(true);
    setError('');
    setSuccess('');
    const res = await apiCall('/api/admin/season/rollover', 'POST');
    setBusy(false);
    setConfirm(false);
    if (!res.ok) { setError(res.error); return; }
    setSuccess(String(res.data.message ?? 'Сезон завершён. Следующий сезон ожидает запуска.'));
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {error && <div className="alert alert--error" role="alert"><span>{error}</span></div>}
      {success && <div className="alert alert--success" role="status"><span>{success}</span></div>}

      {active ? (
        <div className="admin-card" data-testid="season-active">
          <div className="admin-card__title"><CalendarRange size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Активный сезон</div>
          <div className="display" style={{ fontSize: '1.7rem', marginBottom: 4 }}>{active.name}</div>
          <div className="small muted" style={{ marginBottom: 12 }}>{formatDate(active.startsAt)} — {formatDate(active.endsAt)} · сыграно матчей в пересчёте: {totalMatches} · игроков в рейтинге: {totalPlayers}</div>
          <div className="alert alert--info" style={{ marginBottom: 12 }}>
            <AlertTriangle size={18} aria-hidden="true" />
            <span>
              Завершение сезона <strong>необратимо</strong>: рейтинг пересчитывается, снимок таблиц сохраняется в архив сезонов, топ-3 команд и игроков получают трофеи.
              Следующий сезон будет создан, но <strong>не запустится автоматически</strong> — его нужно запустить отдельно кнопкой «Запустить сезон».
            </span>
          </div>
          {!confirm ? (
            <button type="button" className="btn btn-danger" onClick={() => setConfirm(true)}><RotateCcw size={16} aria-hidden="true" /> Завершить сезон</button>
          ) : (
            <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
              <div style={{ fontWeight: 600, color: 'var(--silver-50)', marginBottom: 6 }}>Точно завершить «{active.name}»?</div>
              <p className="small muted" style={{ marginBottom: 10 }}>Текущие даты сезона зафиксируются моментом архивации. Игроки и команды получат награды по текущим таблицам. Следующий сезон появится ниже и будет ждать запуска.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-danger" onClick={rollover} disabled={busy}>{busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <RotateCcw size={15} aria-hidden="true" />} Да, архивировать сезон</button>
                <button type="button" className="btn btn-outline" onClick={() => setConfirm(false)} disabled={busy}>Отмена</button>
              </div>
            </div>
          )}
          <p className="hint" style={{ marginTop: 12 }}>
            Если сезон не завершить вручную, он автоматически архивируется при наступлении даты окончания (при заходе на сайт или по <code>POST /api/cron/season</code> с секретом <code>CRON_SECRET</code>). Следующий сезон при этом всё равно будет ждать запуска администратором.
          </p>
        </div>
      ) : (
        <div className="admin-card" data-testid="season-pending">
          <div className="admin-card__title"><Play size={17} aria-hidden="true" style={{ color: 'var(--accent)' }} /> Сезон ожидает запуска</div>
          {upcoming ? (
            <>
              <div className="display" style={{ fontSize: '1.7rem', marginBottom: 4 }}>{upcoming.name}</div>
              <p className="small muted" style={{ marginBottom: 12, maxWidth: 760 }}>
                Сезон создан, но ещё не запущен: матчи, запись в режимы, вызовы команд и рейтинг начнут работать после старта.
                При запуске дата старта — сейчас, окончание — через 3 месяца, дедлайны записи в «Игру» и «Рейтинговый» — через 30 дней.
              </p>
              <button type="button" className="btn btn-primary btn-lg" onClick={startSeason} disabled={busy} data-testid="season-start">
                {busy ? <Loader2 size={17} className="spin" aria-hidden="true" /> : <Play size={17} aria-hidden="true" />} Запустить сезон
              </button>
            </>
          ) : (
            <>
              <p className="small muted" style={{ marginBottom: 12, maxWidth: 760 }}>
                Активного сезона и сезона, ожидающего запуска, нет. Кнопка ниже создаст следующий сезон по календарю и сразу запустит его на 3 месяца.
              </p>
              <button type="button" className="btn btn-primary btn-lg" onClick={startSeason} disabled={busy} data-testid="season-start">
                {busy ? <Loader2 size={17} className="spin" aria-hidden="true" /> : <Play size={17} aria-hidden="true" />} Создать и запустить сезон
              </button>
            </>
          )}
        </div>
      )}

      <div className="admin-card">
        <div className="admin-card__title"><Trophy size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Архив сезонов <span className="tag tag--silver">{archives.length}</span></div>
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
