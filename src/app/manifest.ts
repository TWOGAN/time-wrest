import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ТАЙМ ВРЕСТ — футбольная лига 6×6',
    short_name: 'ТАЙМ ВРЕСТ',
    description: 'Время борьбы: новости, режимы, топы игроков и команд, личный кабинет, донаты и спонсорство.',
    start_url: '/',
    display: 'standalone',
    background_color: '#040b18',
    theme_color: '#040b18',
    lang: 'ru',
    icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
