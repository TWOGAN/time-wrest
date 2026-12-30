import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TIME WREST — футбольная лига 6×6',
    short_name: 'TIME WREST',
    description: 'Новости, режимы, топы игроков и команд, личный кабинет, донаты и спонсорство.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0c0d0f',
    theme_color: '#0c0d0f',
    lang: 'ru',
    categories: ['sports', 'news'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'Матчи', short_name: 'Матчи', url: '/matches' },
      { name: 'Режимы', short_name: 'Режимы', url: '/modes' },
      { name: 'Топы', short_name: 'Топы', url: '/top' },
      { name: 'Личный кабинет', short_name: 'Кабинет', url: '/account' },
    ],
  };
}
