import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get, run } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { safeHttpUrl, nowIso } from '@/lib/utils';
import { newsSchema } from '@/lib/schemas';

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'news.manage');
  const id = Number(params.id);
  const cur = get<{ id: number; title: string; is_published: number; slug: string }>('SELECT id, title, is_published, slug FROM news WHERE id = ?', id);
  if (!cur) throw notFound('Новость не найдена.');
  const b = await parseBody(req, newsSchema);
  const imageUrl = b.imageUrl ? safeHttpUrl(b.imageUrl) : null;
  const linkUrl = b.linkUrl ? safeHttpUrl(b.linkUrl) : null;
  if (b.imageUrl && !imageUrl) throw badRequest('Некорректная ссылка на изображение.');
  if (b.linkUrl && !linkUrl) throw badRequest('Ссылка должна начинаться с http(s):// или / (внутренняя).');
  const publishedAt = b.publishedAt ? new Date(b.publishedAt) : new Date();
  if (Number.isNaN(publishedAt.getTime())) throw badRequest('Некорректная дата публикации.');
  const isPublished = b.isPublished ?? !!cur.is_published;
  run(
    `UPDATE news SET title = ?, category = ?, excerpt = ?, body = ?, image_url = ?, link_url = ?, link_label = ?,
       is_published = ?, published_at = ?, updated_at = ? WHERE id = ?`,
    b.title, b.category, b.excerpt?.trim() || null, b.body, imageUrl, linkUrl, b.linkLabel?.trim() || null,
    isPublished ? 1 : 0, publishedAt.toISOString(), nowIso(), id,
  );
  logAudit({
    adminId: admin.id, adminName: admin.displayName,
    action: isPublished && !cur.is_published ? 'news.publish' : 'news.update',
    entityType: 'news', entityId: id,
    summary: `Изменена новость #${id} «${b.title}»${isPublished !== !!cur.is_published ? (isPublished ? ' (опубликована)' : ' (снята с публикации)') : ''}`,
    details: { before: { title: cur.title, isPublished: !!cur.is_published }, after: { title: b.title, isPublished } },
    ip: getIp(req),
  });
  return ok({ newsId: id, slug: cur.slug, message: 'Новость сохранена.' });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'news.manage');
  const id = Number(params.id);
  const cur = get<{ title: string; slug: string }>('SELECT title, slug FROM news WHERE id = ?', id);
  if (!cur) throw notFound('Новость не найдена.');
  run('DELETE FROM news WHERE id = ?', id);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'news.delete', entityType: 'news', entityId: id,
    summary: `Удалена новость «${cur.title}»`, details: { title: cur.title, slug: cur.slug }, ip: getIp(req),
  });
  return ok({ message: 'Новость удалена.' });
});
