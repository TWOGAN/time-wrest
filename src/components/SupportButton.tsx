'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Handshake, HeartHandshake, X, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { cn } from '@/lib/format';

interface Props {
  className?: string;
  label?: string;
  compact?: boolean;
}

/**
 * Кнопка «Поддержать»: выбор между «Донат» и «Спонсорство».
 * При выборе спонсорства открывается окно с объяснением, что это значит.
 */
export function SupportButton({ className, label = 'Поддержать', compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'choose' | 'sponsor'>('choose');
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const close = () => { setOpen(false); setTimeout(() => setStep('choose'), 200); };

  const go = (path: string) => {
    close();
    router.push(path);
  };

  return (
    <>
      <button
        type="button"
        className={cn('btn', compact ? 'btn-primary btn-sm' : 'btn-primary', className)}
        onClick={() => { setStep('choose'); setOpen(true); }}
        aria-haspopup="dialog"
      >
        <HeartHandshake size={compact ? 15 : 17} aria-hidden="true" />
        {label}
      </button>

      {open && mounted && createPortal(
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="support-modal-title">
            <button type="button" className="modal__close" onClick={close} aria-label="Закрыть окно">
              <X size={18} aria-hidden="true" />
            </button>

            {step === 'choose' && (
              <>
                <div className="eyebrow">Поддержка лиги</div>
                <h2 id="support-modal-title" className="modal__title" style={{ marginTop: 8 }}>Поддержать «Time Wrest»</h2>
                <p className="muted" style={{ fontSize: '0.92rem', marginBottom: '1.1rem' }}>
                  Выберите, как хотите помочь лиге 6×6: разовый донат или спонсорство конкретной команды либо игрока.
                </p>
                <div style={{ display: 'grid', gap: 10 }}>
                  <button type="button" className="card card--graphite card-hover" onClick={() => go('/support?tab=donate')}
                    style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '16px 18px', textAlign: 'left', cursor: 'pointer', color: 'inherit', width: '100%' }}>
                    <span style={{ display: 'inline-flex', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.05)', color: 'var(--silver-100)', flex: 'none' }}>
                      <HeartHandshake size={24} aria-hidden="true" />
                    </span>
                    <span style={{ flex: 1 }}>
                      <b className="display" style={{ display: 'block', fontSize: '1.3rem', letterSpacing: '0.04em' }}>Донат</b>
                      <span className="muted small">Разовый взнос на развитие лиги: судейство, трансляции, инвентарь и организация матчей. Можно анонимно, чек придёт на почту.</span>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>

                  <button type="button" className="card card--graphite card-hover" onClick={() => setStep('sponsor')}
                    style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '16px 18px', textAlign: 'left', cursor: 'pointer', color: 'inherit', width: '100%' }}>
                    <span style={{ display: 'inline-flex', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', background: 'rgba(255,106,26,0.15)', color: 'var(--accent-soft)', flex: 'none' }}>
                      <Handshake size={24} aria-hidden="true" />
                    </span>
                    <span style={{ flex: 1 }}>
                      <b className="display" style={{ display: 'block', fontSize: '1.3rem', letterSpacing: '0.04em' }}>Спонсорство</b>
                      <span className="muted small">Договор с командой или игроком: ваш логотип или фото — на странице и в блоке «Наши спонсоры».</span>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </>
            )}

            {step === 'sponsor' && (
              <>
                <div className="eyebrow">Спонсорство</div>
                <h2 id="support-modal-title" className="modal__title" style={{ marginTop: 8 }}>Что значит стать спонсором?</h2>
                <p style={{ fontSize: '0.93rem', color: 'var(--silver-200)' }}>
                  Спонсорство — это денежная поддержка конкретной <strong>команды</strong> или <strong>игрока</strong> на срок от 1 месяца до 2 сезонов (до 6 месяцев).
                </p>
                <ul style={{ listStyle: 'none', display: 'grid', gap: 8, margin: '0 0 1rem' }}>
                  {[
                    'Вы выбираете объект спонсорства: команду или игрока.',
                    'Оставляете заявку с суммой и сроком — с вами связывается администратор лиги, чтобы согласовать условия.',
                    'После согласования логотип компании (или фото частного лица) появляется на странице команды или игрока и в блоке «Наши спонсоры» на главной.',
                    'Когда срок договора заканчивается, логотип скрывается автоматически.',
                  ].map((text) => (
                    <li key={text} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: '0.9rem', color: 'var(--silver-200)' }}>
                      <Check size={17} aria-hidden="true" style={{ color: 'var(--green-400)', flex: 'none', marginTop: 2 }} />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
                <div className="alert alert--info" style={{ marginBottom: '1rem' }}>
                  Минимальные суммы: <strong>15 000 ₽</strong> — для игрока, <strong>80 000 ₽</strong> — для команды. Валюта настраивается администратором лиги.
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-outline" onClick={() => setStep('choose')}>
                    <ArrowLeft size={16} aria-hidden="true" /> Назад
                  </button>
                  <button type="button" className="btn btn-primary grow" onClick={() => go('/support?tab=sponsor')}>
                    Оформить заявку <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
