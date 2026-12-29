'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Edit3, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { formatDateTimeShort, cn } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminMatchRow {
  id: number;
  playedAt: string;
  status: string;
  homeScore: number;
  awayScore: number;
  deletedAt: string | null;
  modeName: string;
  seasonName: string;
  tournamentTitle: string | null;
  homeName: string;
  awayName: string;
  revisions: number;
  lastRevisionId: number | null;
}

const STATUS_TAG: Record<string, { label: string; cls: string }> = {
  completed: { label: 'Завершён', cls: 'tag--green' },
  scheduled: { label: 'Запланирован', cls: 'tag--blue' },
  cancelled: { label: 'Отменён', cls: 'tag--dim' },
};

export function MatchesAdminList({ rows, allowManage }: { rows: AdminMatchRow[]; allowManage: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function del(row: AdminMatchRow) {
    if (!window.confirm(`Удалить матч #${row.id} (${row.homeName} ${row.homeScore}:${row.awayScore} ${row.awayName})? Очки будут пересчитаны.`)) return;
    setBusy(`del-${row.id}`);
    const res = await apiCall(`/api/admin/matches/${row.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Матч удалён.') });
    router.refresh();
  }

  async function restore(row: AdminMatchRow) {
    if (!row.lastRevisionId) return;
    if (!window.confirm(`Восстановить матч #${row.id} из последней ревизии? Очки будут пересчитаны.`)) return;
    setBusy(`res-${row.id}`);
    const res = await apiCall(`/api/admin/matches/${row.id}/rollback`, 'POST', { revisionId: row.lastRevisionId });
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Матч восстановлен.') });
    router.refresh();
  }

  return (
    <div>
      {msg && (
        <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'} mb-2`} role="status">
          <span>{msg.text}</span>
          <button type="button" className="link-like" style={{ marginLeft: 'auto', fontSize: '0.8rem' }} onClick={() => setMsg(null)}>Скрыть</button>
        </div>
      )}
      {rows.length === 0 ? (
        <div className="empty-state"><b>Матчей не найдено</b><span>Измените фильтры или добавьте новый матч.</span></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Дата</th>
                <th>Матч</th>
                <th>Режим</th>
                <th>Сезон</th>
                <th>Статус</th>
                <th className="num">Рев.</th>
                {allowManage && <th>Действия</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = STATUS_TAG[r.status] ?? { label: r.status, cls: 'tag--dim' };
                return (
                  <tr key={r.id} style={r.deletedAt ? { opacity: 0.65 } : undefined}>
                    <td className="num strong">{r.id}</td>
                    <td className="nowrap">{formatDateTimeShort(r.playedAt)}</td>
                    <td>
                      <span className="strong">{r.homeName} — {r.awayName}</span>
                      {r.status === 'completed' && <span className="tag tag--silver" style={{ marginLeft: 8 }}>{r.homeScore}:{r.awayScore}</span>}
                    </td>
                    <td>
                      {r.modeName}
                      {r.tournamentTitle && <span className="tiny dim" style={{ display: 'block' }}>{r.tournamentTitle}</span>}
                    </td>
                    <td className="tiny dim">{r.seasonName}</td>
                    <td>
                      <span className={cn('tag', st.cls)}>{r.deletedAt ? 'Удалён' : st.label}</span>
                    </td>
                    <td className="num">{r.revisions}</td>
                    {allowManage && (
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {r.deletedAt ? (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => restore(r)} disabled={busy === `res-${r.id}` || !r.lastRevisionId}>
                              {busy === `res-${r.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <RotateCcw size={13} aria-hidden="true" />} Восстановить
                            </button>
                          ) : (
                            <>
                              <Link href={`/admin/matches/${r.id}`} className="btn btn-outline btn-sm"><Edit3 size={13} aria-hidden="true" /> Изменить</Link>
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => del(r)} disabled={busy === `del-${r.id}`}>
                                {busy === `del-${r.id}` ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Удалить
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
