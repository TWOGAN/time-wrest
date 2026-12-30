import type { Metadata, Viewport } from 'next';
import '@fontsource/oswald/cyrillic-500.css';
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/cyrillic-600.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/cyrillic-700.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/inter/cyrillic-400.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/cyrillic-600.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/cyrillic-700.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/cyrillic-800.css';
import '@fontsource/inter/latin-800.css';
import './globals.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { CookieBanner } from '@/components/CookieBanner';

export const dynamic = 'force-dynamic';

const appUrl = process.env.APP_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'TIME WREST — футбольная лига 6×6',
    template: '%s — TIME WREST',
  },
  description:
    'Футбольная лига «TIME WREST»: матчи 6 на 6 с двумя запасными, три игровых режима, рейтинг игроков и команд, ежемесячные турниры, новости, донаты и спонсорство.',
  keywords: ['футбольная лига', '6 на 6', 'мини-футбол', 'TIME WREST', 'рейтинг игроков', 'турнир', 'спонсорство', 'донаты'],
  applicationName: 'TIME WREST',
  authors: [{ name: 'Футбольная лига «TIME WREST»' }],
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    url: appUrl,
    siteName: 'TIME WREST',
    title: 'TIME WREST — футбольная лига 6×6',
    description: 'Новости, режимы, топы игроков и команд, личный кабинет, донаты и спонсорство футбольной лиги 6×6.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'TIME WREST — футбольная лига 6×6' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TIME WREST — футбольная лига 6×6',
    description: 'Три режима, рейтинг, турниры каждый месяц.',
    images: ['/og-image.png'],
  },
  robots: { index: true, follow: true },
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'TIME WREST',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#0c0d0f',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-scroll-behavior="smooth">
      <body>
        <a href="#main" className="skip-link">Перейти к содержимому</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        <CookieBanner />
      </body>
    </html>
  );
}
