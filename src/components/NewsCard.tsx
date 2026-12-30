import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { NEWS_CATEGORIES, formatDate } from '@/lib/format';
import type { NewsPost } from '@/lib/data';
import { LikeButton } from './LikeButton';

const CATEGORY_TAG: Record<string, string> = {
  match: 'tag--burgundy',
  announcement: 'tag--blue',
  event: 'tag--silver',
  news: 'tag--dim',
};

export function NewsCard({ post, canLike }: { post: NewsPost; canLike: boolean }) {
  return (
    <article className="card card-hover news-card">
      <Link href={`/news/${post.slug}`} className="news-card__media" aria-label={post.title} tabIndex={-1}>
        {post.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.imageUrl} alt="" loading="lazy" width={1200} height={750} />
        ) : (
          <span className="display" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: '2rem', color: 'var(--silver-400)' }}>TIME WREST</span>
        )}
        <span className={`tag ${CATEGORY_TAG[post.category] ?? 'tag--dim'} news-card__cat`}>
          {NEWS_CATEGORIES[post.category] ?? 'Новость'}
        </span>
      </Link>
      <div className="news-card__body">
        <div className="news-card__meta">
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
          {post.authorName && (<><span aria-hidden="true">·</span><span>{post.authorName}</span></>)}
        </div>
        <h3 className="news-card__title">
          <Link href={`/news/${post.slug}`}>{post.title}</Link>
        </h3>
        {post.excerpt && <p className="news-card__excerpt">{post.excerpt}</p>}
        <div className="news-card__footer">
          <LikeButton endpoint={`/api/news/${post.id}/like`} initialLiked={post.likedByMe} initialCount={post.likesCount} canLike={canLike} />
          <Link href={`/news/${post.slug}`} className="link-arrow">
            Читать <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
