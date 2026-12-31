import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, Lock, Mail, ReceiptText, XCircle } from 'lucide-react';
import { getDonationByPublicId } from '@/lib/payments';
import { get } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { formatDateTime, formatMoney, cn } from '@/lib/format';
import { DemoPayButton } from '@/components/DemoPayButton';

export const metadata: Metadata = { title: 'Оплата доната', robots: { index: false, follow: false } };

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Ожидает оплаты', cls: 'tag--amber' },
  paid: { label: 'Оплачен', cls: 'tag--green' },
  failed: { label: 'Ошибка оплаты', cls: 'tag--burgundy' },
  refunded: { label: 'Возврат', cls: 'tag--dim' },
};

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = getDonationByPublicId(id);
  if (!d) notFound();
  const symbol = getSetting('currency_symbol', '₽');
  const target = d.targetType === 'team'
    ? `Команда «${get<{ name: string }>('SELECT name FROM teams WHERE id = ?', d.targetTeamId ?? 0)?.name ?? '—'}»`
    : d.targetType === 'player'
      ? `Игрок ${get<{ display_name: string }>('SELECT display_name FROM players WHERE id = ?', d.targetPlayerId ?? 0)?.display_name ?? '—'}`
      : 'Общий сбор лиги';
  const st = STATUS[d.status] ?? STATUS.pending;

  return (
    <section className="section section--tight">
      <div className="container" style={{ maxWidth: 720 }}>
        <div className="breadcrumbs"><Link href="/support?tab=donate">← Поддержка лиги</Link><span className="sep">/</span><span>Оплата</span></div>
        <div className="card card--cut card-pad" style={{ padding: 'clamp(20px, 3.4vw, 36px)' }}>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <div className="eyebrow">Платёж {d.provider === 'demo' ? '· демо-режим' : d.provider === 'yookassa' ? '· ЮKassa' : '· Stripe'}</div>
              <h1 className="display" style={{ fontSize: 'clamp(1.8rem, 4vw, 2.6rem)', marginTop: 6 }}>{formatMoney(d.amount, symbol)}</h1>
              <div className="tiny dim mono">Операция {d.publicId}</div>
            </div>
            <span className={cn('tag', st.cls)}>{d.status === 'paid' ? <CheckCircle2 size={13} aria-hidden="true" /> : d.status === 'pending' ? <Clock size={13} aria-hidden="true" /> : <XCircle size={13} aria-hidden="true" />} {st.label}</span>
          </div>

          <div className="card card--graphite card-pad mb-3">
            <div className="grid grid-2" style={{ gap: '0.7rem' }}>
              <div><div className="tiny dim uppercase" style={{ letterSpacing: '0.1em' }}>Плательщик</div><div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)' }}>{d.isAnonymous ? 'Анонимно' : d.donorName || 'Болельщик'}</div></div>
              <div><div className="tiny dim uppercase" style={{ letterSpacing: '0.1em' }}>Назначение</div><div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)' }}>{target}</div></div>
              <div><div className="tiny dim uppercase" style={{ letterSpacing: '0.1em' }}>Email для чека</div><div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)' }}>{d.donorEmail}</div></div>
              <div><div className="tiny dim uppercase" style={{ letterSpacing: '0.1em' }}>Создан</div><div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)' }}>{formatDateTime(d.createdAt)}</div></div>
              {d.message && <div style={{ gridColumn: '1 / -1' }}><div className="tiny dim uppercase" style={{ letterSpacing: '0.1em' }}>Сообщение</div><div className="small">«{d.message}»</div></div>}
            </div>
          </div>

          {d.status === 'pending' && d.provider === 'demo' && (
            <>
              <div className="alert alert--info mb-3">
                <Lock size={17} aria-hidden="true" />
                <span>
                  Это <strong>демонстрационная оплата</strong>: реальные деньги не списываются, данные карты никуда не вводятся и не хранятся.
                  Нажмите кнопку — тестовый провайдер подтвердит платёж, после чего чек будет отправлен на <strong>{d.donorEmail}</strong>.
                </span>
              </div>
              <DemoPayButton publicId={d.publicId} amountLabel={formatMoney(d.amount, symbol)} />
            </>
          )}

          {d.status === 'pending' && d.provider !== 'demo' && (
            <div className="alert alert--info">
              <Lock size={17} aria-hidden="true" />
              <span>Платёж создан через внешнего провайдера. Если вы ещё не завершили оплату, вернитесь на страницу поддержки и создайте платёж заново.</span>
            </div>
          )}

          {d.status === 'paid' && (
            <div className="alert alert--success">
              <CheckCircle2 size={20} aria-hidden="true" />
              <span>
                <strong>Спасибо за поддержку лиги!</strong> Платёж подтверждён {d.paidAt ? formatDateTime(d.paidAt) : ''}.
                {d.receiptSentAt ? ' Чек отправлен на вашу почту.' : ' Чек будет отправлен на почту.'}
              </span>
            </div>
          )}

          {(d.status === 'failed' || d.status === 'refunded') && (
            <div className="alert alert--error">
              <XCircle size={18} aria-hidden="true" /><span>Платёж не был завершён. Вы можете создать новый на странице поддержки.</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mt-3">
            <Link href="/support?tab=donate" className="btn btn-outline"><ArrowLeft size={15} aria-hidden="true" /> К поддержке</Link>
            <Link href="/" className="btn btn-ghost">На главную</Link>
          </div>

          <div className="grid grid-2 mt-3" style={{ gap: '0.7rem' }}>
            <div className="flex items-start gap-2 small muted"><ReceiptText size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} /><span>Чек формируется автоматически и отправляется на email, указанный при создании платежа.</span></div>
            <div className="flex items-start gap-2 small muted"><Mail size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} /><span>Письма с чеками и восстановлением пароля сохраняются в исходящем журнале (в демо-режиме — без реальной отправки).</span></div>
          </div>
        </div>
      </div>
    </section>
  );
}
