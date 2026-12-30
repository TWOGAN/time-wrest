import type { MetadataRoute } from 'next';
import { all } from '@/lib/db';

export const dynamic = 'force-dynamic';

const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/news`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/modes`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/join`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/matches`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/top`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/hall-of-fame`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/rules`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/support`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/contacts`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/consent`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];
  try {
    for (const n of all<{ slug: string; published_at: string }>("SELECT slug, published_at FROM news WHERE is_published = 1 ORDER BY published_at DESC LIMIT 500")) {
      entries.push({ url: `${base}/news/${n.slug}`, lastModified: new Date(n.published_at), changeFrequency: 'weekly', priority: 0.8 });
    }
    for (const t of all<{ id: number; updated_at: string | null; created_at: string }>("SELECT id, updated_at, created_at FROM teams WHERE status = 'active'")) {
      entries.push({ url: `${base}/teams/${t.id}`, lastModified: new Date(t.updated_at ?? t.created_at), changeFrequency: 'weekly', priority: 0.7 });
    }
    for (const p of all<{ id: number; created_at: string }>('SELECT id, created_at FROM players WHERE user_id IS NOT NULL')) {
      entries.push({ url: `${base}/players/${p.id}`, lastModified: new Date(p.created_at), changeFrequency: 'weekly', priority: 0.6 });
    }
    for (const m of all<{ id: number; updated_at: string | null; played_at: string }>("SELECT id, updated_at, played_at FROM matches WHERE deleted_at IS NULL AND status <> 'cancelled' ORDER BY played_at DESC LIMIT 500")) {
      entries.push({ url: `${base}/matches/${m.id}`, lastModified: new Date(m.updated_at ?? m.played_at), changeFrequency: 'monthly', priority: 0.5 });
    }
  } catch (err) {
    console.error('[sitemap] Не удалось прочитать данные из БД:', err);
  }
  return entries;
}
