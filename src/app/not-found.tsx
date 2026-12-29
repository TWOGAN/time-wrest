import Link from 'next/link';
import { ArrowLeft, Home, Newspaper, Trophy, Swords } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="error-page">
      <div className="container">
        <div className="error-page__code" aria-hidden="true">404</div>
        <div className="eyebrow" style={{ justifyContent: 'center' }}>Мяч ушёл за пределы поля</div>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 4.6vw, 3.2rem)', margin: '10px 0 10px' }}>Страница не найдена</h1>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto 22px' }}>
          Возможно, ссылка устарела, матч перенесли, а новость переехала в архив. Попробуйте начать с главной или загляните в топы лиги.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn btn-primary"><Home size={16} aria-hidden="true" /> На главную</Link>
          <Link href="/news" className="btn btn-outline"><Newspaper size={16} aria-hidden="true" /> Новости</Link>
          <Link href="/top" className="btn btn-outline"><Trophy size={16} aria-hidden="true" /> Топы</Link>
          <Link href="/modes" className="btn btn-outline"><Swords size={16} aria-hidden="true" /> Режимы</Link>
        </div>
        <div style={{ marginTop: 22 }}>
          <Link href="/" className="link-arrow"><ArrowLeft size={15} aria-hidden="true" /> Вернуться на домашнюю арену</Link>
        </div>
      </div>
    </section>
  );
}
