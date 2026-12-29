import Link from 'next/link';
import { Plus } from 'lucide-react';
import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { NewsAdminList, type AdminNewsRow } from '@/components/admin/NewsAdminList';

export const metadata = { title: 'Новости' };

export default async function AdminNewsPage() {
  await guardAdminPage('news.manage');
  const rows = all<{
    id: number; slug: string; title: string; category: string; is_published: number; published_at: string;
    likes: number; author_name: string | null; image_url: string | null;
  }>(
    `SELECT n.id, n.slug, n.title, n.category, n.is_published, n.published_at, n.image_url, u.display_name AS author_name,
            (SELECT COUNT(*) FROM news_likes l WHERE l.news_id = n.id) AS likes
     FROM news n LEFT JOIN users u ON u.id = n.author_id ORDER BY n.published_at DESC, n.id DESC`,
  ).map<AdminNewsRow>((r) => ({
    id: r.id, slug: r.slug, title: r.title, category: r.category, isPublished: !!r.is_published,
    publishedAt: r.published_at, likes: r.likes, authorName: r.author_name, imageUrl: r.image_url,
  }));

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Инфоповоды</div>
          <h1 className="admin-title">Новости</h1>
          <div className="admin-sub">Посты в стиле соцсетей: фото, подпись и ссылка. Публикуйте анонсы матчей, итоги и ссылки на просмотр — гости и игроки смогут ставить лайки.</div>
        </div>
        <Link href="/admin/news/new" className="btn btn-primary"><Plus size={16} aria-hidden="true" /> Написать новость</Link>
      </div>
      <div className="admin-card">
        <NewsAdminList rows={rows} />
      </div>
    </>
  );
}
