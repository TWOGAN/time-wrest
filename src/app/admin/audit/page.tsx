import Link from 'next/link';
import { guardAdminPage } from '@/lib/admin-guard';
import { all, get, parseJson } from '@/lib/db';
import { firstParam, type SearchParams } from '@/lib/api';
import { formatDateTime, truncate, escapeLike } from '@/lib/format';

export const metadata = { title: 'Журнал действий' };

const PAGE_SIZE = 30;

function actionTag(action: string): string {
  if (action.startsWith('match.')) return 'tag--blue';
  if (action.startsWith('news.')) return 'tag--silver';
  if (action.startsWith('season.') || action.startsWith('rules.')) return 'tag--burgundy';
  if (action.startsWith('staff.') || action.startsWith('user.')) return 'tag--amber';
  return '';
}

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await guardAdminPage('audit.view');
  const sp = await searchParams;
  const action = firstParam(sp.action, 'all');
  const q = firstParam(sp.q, '').trim().slice(0, 80);
  const page = Math.max(1, Math.floor(Number(firstParam(sp.page, '1')) || 1));

  const where: string[] = [];
  const params: Array<string | number> = [];
  if (action !== 'all') { where.push('action = ?'); params.push(action); }
  if (q) { where.push("(summary LIKE ? ESCAPE '\\' OR admin_name LIKE ? ESCAPE '\\')"); const t = `%${escapeLike(q)}%`; params.push(t, t); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = get<{ c: number }>(`SELECT COUNT(*) AS c FROM audit_log ${whereSql}`, ...params)?.c ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = all<{
    id: number; admin_name: string | null; action: string; entity_type: string | null; entity_id: number | null;
    summary: string; details_json: string | null; ip: string | null; created_at: string;
  }>(
    `SELECT id, admin_name, action, entity_type, entity_id, summary, details_json, ip, created_at FROM audit_log ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
    ...params, PAGE_SIZE, (safePage - 1) * PAGE_SIZE,
  );
  const actions = all<{ action: string }>('SELECT DISTINCT action FROM audit_log ORDER BY action').map((a) => a.action);

  function href(patch: Record<string, string | number>): string {
    const s = new URLSearchParams();
    const merged = { action, q, page: 1, ...patch };
    for (const [k, v] of Object.entries(merged)) {
      if (v === '' || v === 'all' || (k === 'page' && v === 1)) continue;
      s.set(k, String(v));
    }
    const qs = s.toString();
    return qs ? `/admin/audit?${qs}` : '/admin/audit';
  }

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Прозрачность и контроль</div>
          <h1 className="admin-title">Журнал действий</h1>
          <div className="admin-sub">Аудит: кто, когда и что изменил — статистика матчей, новости, пользователи, спонсоры, коэффициенты, сезоны. Для матчей доступен откат к предыдущей версии.</div>
        </div>
      </div>

      <form method="GET" action="/admin/audit" className="admin-card" style={{ marginBottom: 14 }}>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', alignItems: 'end' }}>
          <div className="field">
            <label className="label" htmlFor="au-action">Тип действия</label>
            <select id="au-action" name="action" className="select" defaultValue={action}>
              <option value="all">Все действия</option>
              {actions.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="au-q">Поиск по описанию или администратору</label>
            <input id="au-q" name="q" className="input" defaultValue={q} placeholder="Например: «Шторм» или «Громов»" maxLength={80} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-outline">Показать</button>
            {(action !== 'all' || q) && <Link href="/admin/audit" className="btn btn-ghost">Сбросить</Link>}
          </div>
        </div>
      </form>

      <div className="admin-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="admin-card__title" style={{ marginBottom: 0 }}>Записи <span className="tag tag--silver">{total}</span></div>
          <span className="tiny dim">Страница {safePage} из {totalPages}</span>
        </div>
        {rows.length === 0 ? (
          <div className="empty-state"><b>Записей нет</b><span>Измените фильтры или начните работать в админ-панели — каждое действие попадёт в журнал.</span></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Что изменил</th><th>IP</th><th>Детали</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const details = parseJson<unknown>(r.details_json, null);
                  const matchLink = r.entity_type === 'match' && r.entity_id ? `/admin/matches/${r.entity_id}` : null;
                  return (
                    <tr key={r.id}>
                      <td className="nowrap small">{formatDateTime(r.created_at)}</td>
                      <td className="small strong">{r.admin_name ?? 'Система'}</td>
                      <td><span className={`tag ${actionTag(r.action)}`} style={{ fontSize: '0.66rem' }}>{r.action}</span></td>
                      <td className="small">
                        {r.summary}
                        {matchLink && <> · <Link href={matchLink} style={{ textDecoration: 'underline' }}>открыть матч</Link></>}
                      </td>
                      <td className="tiny dim mono">{r.ip ?? '—'}</td>
                      <td>
                        {details ? (
                          <details>
                            <summary className="small" style={{ cursor: 'pointer', color: 'var(--blue-300)' }}>JSON</summary>
                            <pre style={{ maxWidth: 420, maxHeight: 260, overflow: 'auto', fontSize: '0.7rem', background: 'rgba(10,11,13,.7)', padding: 8, borderRadius: 2, border: '1px solid var(--border)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 6 }}>{truncate(JSON.stringify(details, null, 2), 4000)}</pre>
                          </details>
                        ) : <span className="dim">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <nav className="pagination" aria-label="Страницы журнала">
            {safePage > 1 ? <Link href={href({ page: safePage - 1 })}>← Назад</Link> : <span className="is-disabled">← Назад</span>}
            {Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 2).map((p, idx, arr) => (
              <span key={p} style={{ display: 'inline-flex', gap: 4, border: 0, padding: 0 }}>
                {idx > 0 && arr[idx - 1] < p - 1 && <span style={{ border: 0 }}>…</span>}
                {p === safePage ? <span className="is-active">{p}</span> : <Link href={href({ page: p })}>{p}</Link>}
              </span>
            ))}
            {safePage < totalPages ? <Link href={href({ page: safePage + 1 })}>Вперёд →</Link> : <span className="is-disabled">Вперёд →</span>}
          </nav>
        )}
      </div>
    </>
  );
}
