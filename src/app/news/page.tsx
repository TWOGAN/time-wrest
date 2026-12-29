import type { Metadata } from 'next';
import Link from 'next/link';
import { Newspaper } from 'lucide-react';
import { listPublishedNews, PAGE_SIZE_NEWS } from '@/lib/data';
import { getSessionUser } from '@/lib/auth';
import { firstParam, type SearchParams } from '@/lib/api';
import { NEWS_CATEGORIES, cn } from '@/lib/format';
import { NewsCard } from '@/components/NewsCard';

export const metadata: Metadata = {
  title: 'Новости и инфоповоды',
  description: 'Новости футбольной лиги «ТАЙМ ВРЕСТ»: анонсы матчей, итоги туров, турниры, ссылки на записи игр и события лиги.',
};

const CATS = ['all', 'news', 'announcement', 'match', 'event'] as const;

function pageHref(category: string, page: number): string {
  const sp = new URLSearchParams();
  if (category !== 'all') sp.set('category', category);
  if (page > 1) sp.set('page', String(page));
  const q = sp.toString();
  return q ? `/news?${q}` : '/news';
}

export default async function NewsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getSessionUser();
  const sp = await searchParams;
  const catRaw = firstParam(sp.category, 'all');
  const category = (CATS as readonly string[]).includes(catRaw) ? catRaw : 'all';
  const page = Math.max(1, Number(firstParam(sp.page, '1')) || 1);
  const { items, total } = listPublishedNews({
    category: category === 'all' ? null : category,
    limit: PAGE_SIZE_NEWS,
    offset: (page - 1) * PAGE_SIZE_NEWS,
    viewerId: user?.id,
  });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE_NEWS));

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Новости</span></div>
          <div className="eyebrow">Инфоповоды лиги</div>
          <h1 className="page-head__title">Новости и <span className="text-burgundy">анонсы</span></h1>
          <p className="page-head__sub">
            Всё, что происходит в «ТАЙМ ВРЕСТ»: анонсы матчей и турниров, отчёты о турах, ссылки на записи встреч и объяснение правил.
            Ставьте лайки — авторам приятно, а вам полезно.
          </p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="pill-group mb-3" role="tablist" aria-label="Категории новостей">
            {CATS.map((c) => (
              <Link key={c} href={pageHref(c, 1)} className={cn('pill', category === c && 'pill--active')} role="tab" aria-selected={category === c}>
                {c === 'all' ? 'Все' : NEWS_CATEGORIES[c]}
              </Link>
            ))}
          </div>

          {items.length > 0 ? (
            <div className="grid grid-3">
              {items.map((post) => <NewsCard key={post.id} post={post} canLike={!!user} />)}
            </div>
          ) : (
            <div className="empty-state">
              <Newspaper size={30} aria-hidden="true" style={{ margin: '0 auto 10px', color: 'var(--silver-400)' }} />
              <b>В этой категории пока пусто</b>
              <span>Загляните в другие разделы — новости появляются несколько раз в неделю.</span>
            </div>
          )}

          {totalPages > 1 && (
            <nav className="pagination" aria-label="Страницы новостей">
              {page > 1 ? <Link href={pageHref(category, page - 1)}>← Назад</Link> : <span className="is-disabled">← Назад</span>}
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                p === page ? <span key={p} className="is-active" aria-current="page">{p}</span> : <Link key={p} href={pageHref(category, p)}>{p}</Link>
              ))}
              {page < totalPages ? <Link href={pageHref(category, page + 1)}>Вперёд →</Link> : <span className="is-disabled">Вперёд →</span>}
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
