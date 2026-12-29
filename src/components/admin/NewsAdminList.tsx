'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Edit3, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import { cn, formatDateTimeShort, NEWS_CATEGORIES } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface AdminNewsRow {
  id: number; slug: string; title: string; category: string; isPublished: boolean; publishedAt: string;
  likes: number; authorName: string | null; imageUrl: string | null;
}

const CAT_TAG: Record<string, string> = { match: 'tag--burgundy', announcement: 'tag--blue', event: 'tag--silver', news: 'tag--dim' };

export function NewsAdminList({ rows }: { rows: AdminNewsRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function del(row: AdminNewsRow) {
    if (!window.confirm(`Удалить новость «${row.title}»? Лайки также будут удалены.`)) return;
    setBusy(row.id);
    const res = await apiCall(`/api/admin/news/${row.id}`, 'DELETE');
    setBusy(null);
    if (!res.ok) { setMsg({ type: 'error', text: res.error }); return; }
    setMsg({ type: 'success', text: String(res.data.message ?? 'Новость удалена.') });
    router.refresh();
  }

  if (rows.length === 0) return <div className="empty-state"><b>Новостей пока нет</b><span>Напишите первый инфоповод — он появится в ленте на главной и в разделе «Новости».</span></div>;

  return (
    <div>
      {msg && <div className={`alert ${msg.type === 'success' ? 'alert--success' : 'alert--error'} mb-2`} role="status"><span>{msg.text}</span><button type="button" className="link-like" style={{ marginLeft: 'auto' }} onClick={() => setMsg(null)}>Скрыть</button></div>}
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Новость</th><th>Категория</th><th>Статус</th><th>Публикация</th><th className="num">Лайки</th><th>Действия</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="strong">{r.title}</span>
                  <span className="tiny dim" style={{ display: 'block' }}>#{r.id} · /news/{r.slug}{r.authorName ? ` · автор: ${r.authorName}` : ''}</span>
                </td>
                <td><span className={cn('tag', CAT_TAG[r.category] ?? 'tag--dim')}>{NEWS_CATEGORIES[r.category] ?? r.category}</span></td>
                <td>{r.isPublished ? <span className="tag tag--green">Опубликована</span> : <span className="tag tag--amber">Черновик</span>}</td>
                <td className="nowrap">{formatDateTimeShort(r.publishedAt)}</td>
                <td className="num">{r.likes}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <Link href={`/admin/news/${r.id}`} className="btn btn-outline btn-sm"><Edit3 size={13} aria-hidden="true" /> Изменить</Link>
                    {r.isPublished && <Link href={`/news/${r.slug}`} className="btn btn-ghost btn-sm" target="_blank"><ExternalLink size={13} aria-hidden="true" /> Открыть</Link>}
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => del(r)} disabled={busy === r.id}>
                      {busy === r.id ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />} Удалить
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
