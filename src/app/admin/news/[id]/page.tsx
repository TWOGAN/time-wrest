import { notFound } from 'next/navigation';
import { guardAdminPage } from '@/lib/admin-guard';
import { get } from '@/lib/db';
import { NewsEditor } from '@/components/admin/NewsEditor';

export const metadata = { title: 'Редактирование новости' };

export default async function AdminNewsEditPage({ params }: { params: Promise<{ id: string }> }) {
  await guardAdminPage('news.manage');
  const { id } = await params;
  const n = get<{
    id: number; slug: string; title: string; category: string; excerpt: string | null; body: string;
    image_url: string | null; link_url: string | null; link_label: string | null; is_published: number; published_at: string;
  }>('SELECT id, slug, title, category, excerpt, body, image_url, link_url, link_label, is_published, published_at FROM news WHERE id = ?', Number(id));
  if (!n) notFound();
  return (
    <NewsEditor
      initial={{
        id: n.id, slug: n.slug, title: n.title, category: n.category as 'news' | 'announcement' | 'match' | 'event',
        excerpt: n.excerpt ?? '', body: n.body, imageUrl: n.image_url ?? '', linkUrl: n.link_url ?? '', linkLabel: n.link_label ?? '',
        isPublished: !!n.is_published, publishedAt: n.published_at,
      }}
    />
  );
}
