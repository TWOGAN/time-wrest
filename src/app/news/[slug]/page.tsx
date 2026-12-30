import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Calendar, ExternalLink, Link2, User } from 'lucide-react';
import { getNewsBySlug, listPublishedNews } from '@/lib/data';
import { getSessionUser } from '@/lib/auth';
import { isStaff } from '@/lib/permissions';
import { formatDate, NEWS_CATEGORIES, safeHttpUrl } from '@/lib/format';
import { LikeButton } from '@/components/LikeButton';
import { NewsCard } from '@/components/NewsCard';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getNewsBySlug(slug);
  if (!post) return { title: 'Новость не найдена' };
  return {
    title: post.title,
    description: post.excerpt ?? post.body.slice(0, 160),
    openGraph: {
      title: post.title,
      description: post.excerpt ?? undefined,
      type: 'article',
      publishedTime: post.publishedAt,
      images: post.imageUrl ? [post.imageUrl] : undefined,
    },
  };
}

const CAT_TAG: Record<string, string> = { match: 'tag--burgundy', announcement: 'tag--blue', event: 'tag--silver', news: 'tag--dim' };

export default async function NewsDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getSessionUser();
  const post = getNewsBySlug(slug, user?.id);
  if (!post || (!post.isPublished && !isStaff(user))) notFound();
  const related = listPublishedNews({ limit: 4, viewerId: user?.id }).items.filter((p) => p.id !== post.id).slice(0, 3);
  const link = safeHttpUrl(post.linkUrl);
  const external = !!link && /^https?:\/\//i.test(link);
  const paragraphs = post.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: post.title,
    description: post.excerpt ?? undefined,
    datePublished: post.publishedAt,
    image: post.imageUrl ? [post.imageUrl] : undefined,
    author: { '@type': 'Organization', name: post.authorName ?? 'TIME WREST' },
    publisher: { '@type': 'Organization', name: 'TIME WREST' },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article>
        <section className="page-head" style={{ paddingBottom: 26 }}>
          <div className="container container-narrow">
            <div className="breadcrumbs">
              <Link href="/">Главная</Link><span className="sep">/</span><Link href="/news">Новости</Link><span className="sep">/</span><span>{NEWS_CATEGORIES[post.category]}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`tag ${CAT_TAG[post.category] ?? 'tag--dim'}`}>{NEWS_CATEGORIES[post.category]}</span>
              {!post.isPublished && <span className="tag tag--amber">Черновик · виден только сотрудникам</span>}
            </div>
            <h1 className="page-head__title" style={{ fontSize: 'clamp(1.9rem, 4.6vw, 3.4rem)', lineHeight: 1.02 }}>{post.title}</h1>
            <div className="flex flex-wrap items-center gap-3 muted small" style={{ marginTop: 16 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Calendar size={15} aria-hidden="true" /> <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time></span>
              {post.authorName && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><User size={15} aria-hidden="true" /> {post.authorName}</span>}
            </div>
          </div>
        </section>

        <section className="section section--tight">
          <div className="container container-narrow">
            {post.imageUrl && (
              <div className="news-hero mb-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={post.imageUrl} alt={post.title} width={1200} height={750} />
              </div>
            )}

            {post.excerpt && (
              <p className="lead" style={{ marginBottom: 22, paddingLeft: 16, borderLeft: '4px solid var(--burgundy-500)' }}>{post.excerpt}</p>
            )}

            <div className="article-body">
              {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginTop: 26, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
              <LikeButton endpoint={`/api/news/${post.id}/like`} initialLiked={post.likedByMe} initialCount={post.likesCount} canLike={!!user} />
              {link && (
                <a href={link} className="btn btn-primary" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  {post.linkLabel || 'Перейти'} {external ? <ExternalLink size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
                </a>
              )}
            </div>

            <div style={{ marginTop: 22 }}>
              <Link href="/news" className="link-arrow"><ArrowLeft size={15} aria-hidden="true" /> Все новости</Link>
            </div>
          </div>
        </section>
      </article>

      {related.length > 0 && (
        <section className="section section--alt">
          <div className="container">
            <div className="section-head">
              <div>
                <div className="eyebrow">Читайте также</div>
                <h2 className="section-title" style={{ fontSize: 'clamp(1.7rem, 3.4vw, 2.5rem)' }}>Другие <em>инфоповоды</em></h2>
              </div>
              <Link href="/news" className="link-arrow"><Link2 size={15} aria-hidden="true" /> Все новости</Link>
            </div>
            <div className="grid grid-3">
              {related.map((p) => <NewsCard key={p.id} post={p} canLike={!!user} />)}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
