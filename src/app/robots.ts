import type { MetadataRoute } from 'next';

// Должен вычисляться на каждом запросе: иначе APP_URL «запекается» на этапе сборки
// (в Docker-образе GitHub Actions его нет → в robots.txt оставался localhost:3000).
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/account', '/api/', '/support/checkout/', '/reset-password', '/forgot-password'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
