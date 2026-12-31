import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, HeartHandshake, Info, Users } from 'lucide-react';
import { getSupportPageData } from '@/lib/data';
import { getNumericSetting } from '@/lib/settings';
import { firstParam, type SearchParams } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { SupportTabs } from '@/components/SupportTabs';
import { SponsorTiles } from '@/components/SponsorTiles';

export const metadata: Metadata = {
  title: 'Донаты и спонсорство',
  description: 'Поддержите футбольную лигу «TIME WREST»: разовый донат с чеком на почту или спонсорство команды / игрока с размещением логотипа.',
};

export default async function SupportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const tab = firstParam(sp.tab, 'donate') === 'sponsor' ? 'sponsor' : 'donate';
  const donateStatus = firstParam(sp.donate, '');
  const data = getSupportPageData();
  const sym = data.limits.symbol;
  const donationMin = getNumericSetting('donation_min', 100);
  const pct = Math.min(100, data.goal > 0 ? (data.raised / data.goal) * 100 : 0);

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Поддержка</span></div>
          <div className="eyebrow">Донаты и спонсорство</div>
          <h1 className="page-head__title">Поддержи <span className="text-burgundy">борьбу</span></h1>
          <p className="page-head__sub">
            «TIME WREST» — лига для игроков и болельщиков. Донат помогает оплачивать судейство, трансляции и инвентарь,
            а спонсорство — это адресная поддержка конкретной команды или игрока с размещением вашего логотипа.
          </p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          {donateStatus === 'success' && (
            <div className="alert alert--success mb-3"><CheckCircle2 size={18} aria-hidden="true" /><span>Оплата прошла успешно! Чек отправлен на указанный email. Спасибо за поддержку лиги!</span></div>
          )}
          {donateStatus === 'cancel' && (
            <div className="alert alert--warn mb-3"><Info size={18} aria-hidden="true" /><span>Оплата была отменена. Вы можете попробовать снова — платёж не был списан.</span></div>
          )}

          <div className="card card--cut card-pad mb-3" style={{ background: 'linear-gradient(110deg, rgba(30,32,36,.95), rgba(18,20,23,.94))' }}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="eyebrow">Сбор сезона</div>
                <div className="display" style={{ fontSize: 'clamp(2rem, 4.4vw, 3rem)', marginTop: 6 }}>{formatMoney(data.raised, sym)} <span style={{ color: 'var(--silver-400)', fontSize: '0.5em', fontWeight: 500 }}>из {formatMoney(data.goal, sym)}</span></div>
                <div className="small muted" style={{ marginTop: 4 }}>Собрано {pct.toFixed(0)}% · донатов: {data.donationsCount} · каждый взнос идёт на развитие лиги</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="tag tag--green"><HeartHandshake size={12} aria-hidden="true" /> Прозрачный сбор</span>
                <span className="tag tag--blue">{data.provider === 'demo' ? 'Демо-провайдер оплаты' : data.provider === 'yookassa' ? 'Оплата через ЮKassa' : 'Оплата через Stripe'}</span>
              </div>
            </div>
            <div className="slot-meter" style={{ marginTop: 14, height: 10 }}><i style={{ width: `${pct}%` }} /></div>
          </div>

          <SupportTabs
            initialTab={tab}
            limits={data.limits}
            donationMin={donationMin}
            teams={data.teams}
            players={data.players}
            raised={data.raised}
            goal={data.goal}
          />
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <div className="section-head">
            <div className="section-head__text">
              <div className="eyebrow">Наши спонсоры</div>
              <h2 className="section-title">Спасибо тем, кто <em>с нами</em></h2>
              <p className="section-sub">Логотипы активных спонсоров автоматически скрываются по окончании срока договора.</p>
            </div>
          </div>
          {data.sponsors.length > 0 ? <SponsorTiles sponsors={data.sponsors} /> : (
            <div className="empty-state"><b>Спонсоров пока нет</b><span>Станьте первым партнёром лиги — заполните заявку выше.</span></div>
          )}

          <div className="grid grid-2 mt-4">
            <div className="card card-pad">
              <h3 style={{ fontSize: '1.3rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><Users size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Недавно поддержали лигу</h3>
              {data.recentDonations.length > 0 ? (
                <div className="mini-list">
                  {data.recentDonations.map((d, i) => (
                    <div key={i} className="mini-row" style={{ alignItems: 'flex-start' }}>
                      <span className="mini-row__main">
                        <span className="mini-row__name">{d.name}</span>
                        {d.message && <span className="small muted" style={{ display: 'block', fontWeight: 400, textTransform: 'none', letterSpacing: 0, whiteSpace: 'normal' }}>«{d.message}»</span>}
                        <span className="tiny dim">{formatDate(d.createdAt)}</span>
                      </span>
                      <span className="mini-row__pts" style={{ color: 'var(--green-400)' }}>{formatMoney(d.amount, sym)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="small muted">Пока никто не оставил публичный донат. Будьте первым — или выберите анонимный донат.</p>
              )}
            </div>
            <div className="card card-pad">
              <h3 style={{ fontSize: '1.3rem', marginBottom: 12 }}>Куда идут средства</h3>
              <ul style={{ listStyle: 'none', display: 'grid', gap: 10 }}>
                {[
                  ['Судейство', 'Оплата работы арбитров на матчах всех трёх режимов.'],
                  ['Трансляции', 'Съёмка и публикация записей встреч, ссылки в новостях.'],
                  ['Инвентарь и арена', 'Мячи, манишки, вода и аренда площадки 6×6.'],
                  ['Награды', 'Трофеи и призы для топ-3 игроков и команд сезона.'],
                ].map(([t, d]) => (
                  <li key={t} className="small" style={{ display: 'flex', gap: 9 }}>
                    <span style={{ width: 8, height: 8, background: 'var(--burgundy-400)', transform: 'skewX(-20deg)', flex: 'none', marginTop: 6 }} aria-hidden="true" />
                    <span><strong style={{ color: 'var(--silver-50)' }}>{t}.</strong> <span className="muted">{d}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
