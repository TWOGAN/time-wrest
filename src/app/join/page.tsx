import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Mail, MessageCircle, Phone, Send } from 'lucide-react';
import { getSettings } from '@/lib/settings';
import { safeHttpUrl } from '@/lib/format';
import { vkProfileUrl } from '@/lib/league-applications-shared';
import { LeagueJoinForm } from '@/components/LeagueJoinForm';

export const metadata: Metadata = {
  title: 'Вступить в лигу',
  description: 'Заявка на вступление в футбольную лигу «TIME WREST» 6×6: оставьте контакт — администратор свяжется с вами и поможет выбрать команду или заявить свою.',
};

const AFTER_STEPS = [
  'Заявка сохраняется на сайте и приходит администратору лиги в ВК.',
  'С вами связываются по указанному контакту: уточняют формат, позицию и удобное время.',
  'Создаёте игровой профиль и выбираете команду — или собираете свою из 6–8 человек.',
];

export default function JoinPage() {
  const s = getSettings();
  const vkUrl = vkProfileUrl(s.league_vk);
  const tgUrl = safeHttpUrl(s.league_telegram);
  const email = s.league_email?.trim();
  const phone = s.league_phone?.trim();

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Вступить в лигу</span></div>
          <div className="eyebrow">Заявка в лигу</div>
          <h1 className="page-head__title">Вступить <span className="text-burgundy">в лигу</span></h1>
          <p className="page-head__sub">
            Хотите играть, собрать команду или задать вопрос организаторам? Оставьте заявку — она попадёт администратору лиги
            на сайт и в ВК, а с вами свяжутся по указанному контакту.
          </p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="grid grid-2-1" style={{ alignItems: 'start' }}>
            <LeagueJoinForm />

            <aside style={{ display: 'grid', gap: 'clamp(14px, 2vw, 20px)' }}>
              <div className="card card-pad">
                <div className="eyebrow">После отправки</div>
                <h2 style={{ fontSize: '1.3rem', margin: '10px 0 12px' }}>Что будет дальше</h2>
                <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
                  {AFTER_STEPS.map((step, i) => (
                    <li key={step} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <span style={{ fontFamily: 'var(--font-cond)', fontWeight: 600, color: 'var(--accent)', flex: 'none', lineHeight: 1.5 }}>[0{i + 1}]</span>
                      <span className="small muted" style={{ lineHeight: 1.55 }}>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="card card-pad">
                <div className="eyebrow">Связаться напрямую</div>
                <h2 style={{ fontSize: '1.3rem', margin: '10px 0 12px' }}>Контакты лиги</h2>
                <div style={{ display: 'grid', gap: 10 }}>
                  {vkUrl && (
                    <a href={vkUrl} target="_blank" rel="noopener noreferrer" className="link-arrow" style={{ color: 'var(--silver-100)' }}>
                      <MessageCircle size={16} aria-hidden="true" /> ВКонтакте
                    </a>
                  )}
                  {tgUrl && (
                    <a href={tgUrl} target="_blank" rel="noopener noreferrer" className="link-arrow" style={{ color: 'var(--silver-100)' }}>
                      <Send size={16} aria-hidden="true" /> Telegram
                    </a>
                  )}
                  {email && (
                    <a href={`mailto:${email}`} className="link-arrow" style={{ color: 'var(--silver-100)', whiteSpace: 'normal' }}>
                      <Mail size={16} aria-hidden="true" /> {email}
                    </a>
                  )}
                  {phone && (
                    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="link-arrow" style={{ color: 'var(--silver-100)' }}>
                      <Phone size={16} aria-hidden="true" /> {phone}
                    </a>
                  )}
                  {!vkUrl && !email && !phone && <p className="small muted">Контакты скоро появятся.</p>}
                </div>
                <Link href="/contacts" className="link-arrow" style={{ marginTop: 14, display: 'inline-flex' }}>Все контакты <ArrowRight size={15} aria-hidden="true" /></Link>
              </div>

              <div className="card card-pad">
                <h2 style={{ fontSize: '1.15rem', marginBottom: 8 }}>Уже в лиге?</h2>
                <p className="small muted" style={{ marginBottom: 12 }}>Войдите в аккаунт, чтобы управлять командой, составом и записями в режимы.</p>
                <div className="flex flex-wrap gap-2">
                  <Link href="/login" className="btn btn-outline btn-sm">Войти</Link>
                  <Link href="/register?role=player" className="btn btn-ghost btn-sm">Регистрация игрока</Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
