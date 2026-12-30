import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, Mail, MapPin, MessageSquare, Phone, ShieldCheck, Handshake, Newspaper } from 'lucide-react';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = {
  title: 'Контакты',
  description: 'Контакты футбольной лиги «TIME WREST»: почта, телефон, адрес арены, вопросы по спонсорству, донатам и работе сайта.',
};

export default function ContactsPage() {
  const s = getSettings();
  const items = [
    { icon: Mail, title: 'Общие вопросы', value: s.league_email, href: `mailto:${s.league_email}`, note: 'Организация матчей, участие, судейство' },
    { icon: Phone, title: 'Телефон лиги', value: s.league_phone, href: `tel:${s.league_phone.replace(/[^\d+]/g, '')}`, note: 'Ежедневно с 10:00 до 20:00 (МСК)' },
    { icon: MapPin, title: 'Арена', value: s.league_address, href: null, note: 'Домашняя площадка матчей 6×6' },
    { icon: Clock, title: 'Игровые дни', value: 'Сб–Вс · 18:00–22:00', href: null, note: 'Рейтинговые матчи — среда и четверг, турниры — последняя суббота месяца' },
  ];

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Контакты</span></div>
          <div className="eyebrow">Связаться с лигой</div>
          <h1 className="page-head__title">Контакты</h1>
          <p className="page-head__sub">Есть вопрос об участии, спонсорстве или работе сайта? Напишите нам — отвечаем в течение рабочего дня.</p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="grid grid-2">
            {items.map((it) => (
              <div key={it.title} className="card card-pad card-hover" style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <span style={{ display: 'inline-flex', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', background: 'rgba(255,106,26,0.12)', color: 'var(--blue-300)', flex: 'none' }}>
                  <it.icon size={22} aria-hidden="true" />
                </span>
                <div>
                  <div className="label">{it.title}</div>
                  <div className="display" style={{ fontSize: '1.35rem', textTransform: 'none', letterSpacing: 0, margin: '4px 0' }}>
                    {it.href ? <a href={it.href} style={{ color: 'var(--silver-50)' }}>{it.value}</a> : it.value}
                  </div>
                  <div className="small muted">{it.note}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-3 mt-4">
            <div className="card card--graphite card-pad">
              <Handshake size={22} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} />
              <h2 style={{ fontSize: '1.25rem', margin: '10px 0 6px' }}>Спонсорство</h2>
              <p className="small muted">Поддержка команды или игрока с размещением логотипа. Минимальные суммы и сроки — в разделе поддержки.</p>
              <Link href="/support?tab=sponsor" className="link-arrow mt-2" style={{ display: 'inline-flex' }}>Оставить заявку →</Link>
            </div>
            <div className="card card--graphite card-pad">
              <ShieldCheck size={22} aria-hidden="true" style={{ color: 'var(--blue-300)' }} />
              <h2 style={{ fontSize: '1.25rem', margin: '10px 0 6px' }}>Данные и безопасность</h2>
              <p className="small muted">Вопросы по обработке персональных данных, выгрузке или удалению аккаунта — пишите на почту лиги с темой «Персональные данные».</p>
              <Link href="/privacy" className="link-arrow mt-2" style={{ display: 'inline-flex' }}>Политика конфиденциальности →</Link>
            </div>
            <div className="card card--graphite card-pad">
              <Newspaper size={22} aria-hidden="true" style={{ color: 'var(--silver-300)' }} />
              <h2 style={{ fontSize: '1.25rem', margin: '10px 0 6px' }}>Пресса и анонсы</h2>
              <p className="small muted">Хотите рассказать о матче или турнире? Присылайте материалы и фото — лучшие попадут в ленту инфоповодов.</p>
              <Link href="/news" className="link-arrow mt-2" style={{ display: 'inline-flex' }}>Инфоповоды лиги →</Link>
            </div>
          </div>

          <div className="card card-pad mt-4">
            <h2 style={{ fontSize: '1.5rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><MessageSquare size={19} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Частые вопросы</h2>
            <div style={{ display: 'grid', gap: 8 }}>
              {[
                ['Как записать команду в режим?', 'Создайте команду (или вступите в существующую), соберите минимум 6 игроков. Капитан открывает раздел «Режимы», выбирает нужный режим и нажимает «Бросить вызов» (в турнире — «Подать заявку»).'],
                ['Сколько игроков в заявке?', 'Основа — 6 полевых/вратарь и 2 запасных, всего 8 человек. Один игрок может быть только в одной команде одновременно.'],
                ['Как стать спонсором?', 'Заполните заявку в разделе «Поддержка → Спонсорство». Администратор свяжется с вами, согласует сумму и срок, после чего загрузит логотип — он появится на странице команды или игрока.'],
                ['Что с моими данными?', 'Аккаунт можно удалить в настройках, а выгрузить все данные — одной кнопкой JSON в личном кабинете. Подробности — в политике конфиденциальности.'],
              ].map(([q, a]) => (
                <details key={q} className="card card--graphite" style={{ padding: '0.85rem 1rem' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--silver-50)' }}>{q}</summary>
                  <p className="small muted" style={{ marginTop: 8 }}>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
