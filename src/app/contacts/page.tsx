import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, Clock, Mail, MapPin, MessageCircle, MessageSquare, Phone, Send, ShieldCheck, Handshake, Newspaper,
} from 'lucide-react';
import { getSettings } from '@/lib/settings';
import { safeHttpUrl } from '@/lib/format';
import { vkProfileUrl } from '@/lib/league-applications-shared';

export const metadata: Metadata = {
  title: 'Контакты',
  description: 'Контакты футбольной лиги «TIME WREST»: почта, телефон, адрес арены, ВКонтакте, вопросы по спонсорству, донатам и работе сайта.',
};

export default function ContactsPage() {
  const s = getSettings();
  const email = s.league_email?.trim() || '';
  const phone = s.league_phone?.trim() || '';
  const vkUrl = vkProfileUrl(s.league_vk);
  const tgUrl = safeHttpUrl(s.league_telegram);
  const items = [
    { icon: Mail, title: 'Общие вопросы', value: email, href: email ? `mailto:${email}` : null, note: 'Организация матчей, участие, судейство', external: false },
    { icon: Phone, title: 'Телефон лиги', value: phone, href: `tel:${phone.replace(/[^\d+]/g, '')}`, note: s.league_phone_hours || 'Ежедневно с 10:00 до 20:00 (МСК)', external: false },
    { icon: MapPin, title: 'Арена', value: s.league_address, href: null, note: 'Домашняя площадка матчей 6×6', external: false },
    { icon: Clock, title: 'Игровые дни', value: s.league_game_days, href: null, note: s.league_game_days_note, external: false },
    ...(vkUrl ? [{ icon: MessageCircle, title: 'ВКонтакте', value: 'Мы во ВКонтакте', href: vkUrl, note: 'Новости лиги, анонсы и связь с администратором', external: true }] : []),
    ...(tgUrl ? [{ icon: Send, title: 'Telegram', value: 'Telegram лиги', href: tgUrl, note: 'Канал и чат лиги', external: true }] : []),
  ];

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Контакты</span></div>
          <div className="eyebrow">Связаться с лигой</div>
          <h1 className="page-head__title">Контакты</h1>
          <p className="page-head__sub">Есть вопрос об участии, спонсорстве или работе сайта? Напишите нам — отвечаем в течение рабочего дня.</p>
          <div className="flex flex-wrap gap-2" style={{ marginTop: 18 }}>
            <Link href="/join" className="btn btn-primary">Оставить заявку на вступление <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link href="/support?tab=sponsor" className="btn btn-outline">Стать спонсором</Link>
          </div>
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
                <div style={{ minWidth: 0 }}>
                  <div className="label">{it.title}</div>
                  <div className="display" style={{ fontSize: '1.35rem', textTransform: 'none', letterSpacing: 0, margin: '4px 0', overflowWrap: 'anywhere' }}>
                    {it.href ? (
                      <a
                        href={it.href}
                        style={{ color: 'var(--silver-50)' }}
                        {...(it.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                      >
                        {it.value}
                      </a>
                    ) : it.value}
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
                ['Как вступить в лигу?', 'Оставьте заявку на странице «Вступить в лигу» — она попадёт администратору на сайт и в ВК, после чего с вами свяжутся по указанному контакту. Если уже готовы играть — сразу регистрируйтесь как игрок.'],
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
