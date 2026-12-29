import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get, run } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { badRequest } from '@/lib/errors';
import { slugify, safeHttpUrl, nowIso } from '@/lib/utils';
import { newsSchema } from '@/lib/schemas';

function uniqueSlug(title: string): string {
  const base = slugify(title).slice(0, 70) || 'news';
  let slug = base;
  let i = 2;
  while (get('SELECT id FROM news WHERE slug = ?', slug)) slug = `${base}-${i++}`;
  return slug;
}

export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'news.manage');
  const b = await parseBody(req, newsSchema);
  const imageUrl = b.imageUrl ? safeHttpUrl(b.imageUrl) : null;
  const linkUrl = b.linkUrl ? safeHttpUrl(b.linkUrl) : null;
  if (b.imageUrl && !imageUrl) throw badRequest('Некорректная ссылка на изображение.');
  if (b.linkUrl && !linkUrl) throw badRequest('Ссылка должна начинаться с http(s):// или / (внутренняя).');
  const now = nowIso();
  const publishedAt = b.publishedAt ? new Date(b.publishedAt) : new Date();
  if (Number.isNaN(publishedAt.getTime())) throw badRequest('Некорректная дата публикации.');
  const isPublished = b.isPublished ?? true;
  const slug = uniqueSlug(b.title);
  const r = run(
    `INSERT INTO news (slug, title, category, excerpt, body, image_url, link_url, link_label, is_published, published_at, author_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    slug, b.title, b.category, b.excerpt?.trim() || null, b.body, imageUrl, linkUrl, b.linkLabel?.trim() || null,
    isPublished ? 1 : 0, publishedAt.toISOString(), admin.id, now,
  );
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: isPublished ? 'news.publish' : 'news.create',
    entityType: 'news', entityId: r.lastInsertRowid,
    summary: `${isPublished ? 'Опубликована новость' : 'Создан черновик'} «${b.title}»`,
    details: { slug, category: b.category, isPublished }, ip: getIp(req),
  });
  return ok({ newsId: r.lastInsertRowid, slug, message: isPublished ? 'Новость опубликована.' : 'Черновик сохранён.' });
});
