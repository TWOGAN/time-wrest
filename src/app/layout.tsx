import type { Metadata, Viewport } from 'next';
import '@fontsource/oswald/cyrillic-500.css';
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/cyrillic-600.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/cyrillic-700.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/montserrat/cyrillic-400.css';
import '@fontsource/montserrat/latin-400.css';
import '@fontsource/montserrat/cyrillic-500.css';
import '@fontsource/montserrat/latin-500.css';
import '@fontsource/montserrat/cyrillic-600.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/cyrillic-700.css';
import '@fontsource/montserrat/latin-700.css';
import './globals.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { CookieBanner } from '@/components/CookieBanner';

export const dynamic = 'force-dynamic';

const appUrl = process.env.APP_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'ТАЙМ ВРЕСТ — футбольная лига 6×6 | Время борьбы',
    template: '%s — ТАЙМ ВРЕСТ',
  },
  description:
    'Футбольная лига «ТАЙМ ВРЕСТ»: матчи 6 на 6 с двумя запасными, три игровых режима, рейтинг игроков и команд, ежемесячные турниры, новости, донаты и спонсорство. Время борьбы!',
  keywords: ['футбольная лига', '6 на 6', 'мини-футбол', 'Тайм Врест', 'рейтинг игроков', 'турнир', 'спонсорство', 'донаты'],
  applicationName: 'ТАЙМ ВРЕСТ',
  authors: [{ name: 'Футбольная лига «ТАЙМ ВРЕСТ»' }],
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    url: appUrl,
    siteName: 'ТАЙМ ВРЕСТ',
    title: 'ТАЙМ ВРЕСТ — футбольная лига 6×6. Время борьбы',
    description: 'Новости, режимы, топы игроков и команд, личный кабинет, донаты и спонсорство футбольной лиги 6×6.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ТАЙМ ВРЕСТ — футбольная лига 6×6',
    description: 'Время борьбы: три режима, рейтинг, турниры каждый месяц.',
  },
  robots: { index: true, follow: true },
  icons: { icon: '/favicon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#040b18',
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-scroll-behavior="smooth">
      <body>
        <a href="#main" className="skip-link">Перейти к содержанию</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        <CookieBanner />
      </body>
    </html>
  );
}
