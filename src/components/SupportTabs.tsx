'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowRight, Building2, CheckCircle2, Coins, Handshake, HeartHandshake, Info, Loader2, Lock, User,
} from 'lucide-react';
import { cn, formatMoney, formatNumber } from '@/lib/format';

interface TeamLite { id: number; name: string; city: string | null; logoUrl: string | null; }
interface PlayerLite { id: number; name: string; teamName: string | null; avatarUrl: string | null; }

interface Props {
  initialTab: 'donate' | 'sponsor';
  limits: { teamMin: number; playerMin: number; maxMonths: number; symbol: string };
  donationMin: number;
  teams: TeamLite[];
  players: PlayerLite[];
  raised: number;
  goal: number;
}

const PRESETS = [500, 1000, 3000, 5000, 10000];

export function SupportTabs({ initialTab, limits, donationMin, teams, players, raised, goal }: Props) {
  const [tab, setTab] = useState<'donate' | 'sponsor'>(initialTab);
  return (
    <div>
      <div className="tabs mb-3" role="tablist" aria-label="Донат или спонсорство">
        <button type="button" role="tab" aria-selected={tab === 'donate'} className={cn('tab', tab === 'donate' && 'tab--active')} onClick={() => setTab('donate')}>
          <HeartHandshake size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 6 }} /> Донат
        </button>
        <button type="button" role="tab" aria-selected={tab === 'sponsor'} className={cn('tab', tab === 'sponsor' && 'tab--active')} onClick={() => setTab('sponsor')}>
          <Handshake size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 6 }} /> Спонсорство
        </button>
      </div>
      {tab === 'donate' ? (
        <DonateForm donationMin={donationMin} symbol={limits.symbol} teams={teams} players={players} raised={raised} goal={goal} />
      ) : (
        <SponsorForm limits={limits} teams={teams} players={players} />
      )}
    </div>
  );
}

function DonateForm({ donationMin, symbol, teams, players, raised, goal }: { donationMin: number; symbol: string; teams: TeamLite[]; players: PlayerLite[]; raised: number; goal: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState<string>('1000');
  const [donorName, setDonorName] = useState('');
  const [email, setEmail] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [message, setMessage] = useState('');
  const [targetType, setTargetType] = useState<'league' | 'team' | 'player'>('league');
  const [targetId, setTargetId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const pct = Math.min(100, goal > 0 ? (raised / goal) * 100 : 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    try {
      const res = await fetch('/api/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(amount), donorEmail: email, donorName: anonymous ? null : donorName || null,
          isAnonymous: anonymous, message: message || null, targetType,
          targetTeamId: targetType === 'team' ? Number(targetId) || null : null,
          targetPlayerId: targetType === 'player' ? Number(targetId) || null : null,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; fields?: Record<string, string>; checkoutUrl?: string };
      if (!res.ok) { setError(data.error ?? 'Не удалось создать платёж.'); setFields(data.fields ?? {}); return; }
      if (data.checkoutUrl && /^https?:\/\//i.test(data.checkoutUrl)) {
        window.location.href = data.checkoutUrl;
      } else if (data.checkoutUrl) {
        router.push(data.checkoutUrl);
      }
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-2" style={{ alignItems: 'start' }}>
      <form onSubmit={submit} className="card card--cut card-pad" noValidate>
        <h2 className="display" style={{ fontSize: '1.8rem', marginBottom: 6 }}>Донат лиге</h2>
        <p className="small muted" style={{ marginBottom: 16 }}>
          Разовый взнос на развитие лиги: судейство, трансляции, инвентарь и организация матчей. Минимальная сумма — {formatMoney(donationMin, symbol)}.
        </p>
        {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}

        <div className="label mb-1">Сумма доната <span className="req">*</span></div>
        <div className="pill-group mb-2">
          {PRESETS.map((p) => (
            <button key={p} type="button" className={cn('pill', amount === String(p) && 'pill--active')} onClick={() => setAmount(String(p))}>{formatNumber(p)} {symbol}</button>
          ))}
        </div>
        <div className="field mb-2">
          <label className="label" htmlFor="don-amount">Своя сумма, {symbol}</label>
          <input id="don-amount" className="input" type="number" min={donationMin} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          {fields.amount && <span className="error-text">{fields.amount}</span>}
        </div>

        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="don-name">Имя (если не анонимно)</label>
            <input id="don-name" className="input" value={donorName} onChange={(e) => setDonorName(e.target.value)} disabled={anonymous} placeholder={anonymous ? 'Анонимно' : 'Как вас подписать'} maxLength={80} />
          </div>
          <div className="field">
            <label className="label" htmlFor="don-email">Email для чека <span className="req">*</span></label>
            <input id="don-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            {fields.donorEmail && <span className="error-text">{fields.donorEmail}</span>}
          </div>
          <div className="field span-2">
            <label className="checkbox-row">
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              <span>Анонимный донат — имя не будет публиковаться и отображаться в списке поддержавших.</span>
            </label>
          </div>
          <div className="field">
            <label className="label" htmlFor="don-target">Назначение</label>
            <select id="don-target" className="select" value={targetType} onChange={(e) => { setTargetType(e.target.value as 'league' | 'team' | 'player'); setTargetId(''); }}>
              <option value="league">Общий сбор лиги</option>
              <option value="team">Поддержать команду</option>
              <option value="player">Поддержать игрока</option>
            </select>
          </div>
          {targetType !== 'league' && (
            <div className="field">
              <label className="label" htmlFor="don-target-id">{targetType === 'team' ? 'Команда' : 'Игрок'} <span className="req">*</span></label>
              <select id="don-target-id" className="select" value={targetId} onChange={(e) => setTargetId(e.target.value)} required>
                <option value="">— выберите —</option>
                {(targetType === 'team' ? teams.map((t) => [String(t.id), t.name]) : players.map((p) => [String(p.id), `${p.name}${p.teamName ? ` (${p.teamName})` : ''}`])).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          )}
          <div className="field span-2">
            <label className="label" htmlFor="don-message">Сообщение (необязательно)</label>
            <textarea id="don-message" className="textarea" style={{ minHeight: 78 }} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Пара тёплых слов лиге…" />
          </div>
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy} style={{ marginTop: 16 }}>
          {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Coins size={18} aria-hidden="true" />} Перейти к оплате
        </button>
        <p className="hint" style={{ marginTop: 10, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <Lock size={14} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
          <span>Платёжные данные банковских карт на сайте не собираются и не хранятся: оплата проходит на стороне платёжного провайдера. Чек автоматически придёт на указанный email.</span>
        </p>
      </form>

      <aside style={{ display: 'grid', gap: 16 }}>
        <div className="card card-pad">
          <div className="eyebrow">Сбор сезона</div>
          <div className="flex items-end justify-between gap-2" style={{ marginTop: 8 }}>
            <div className="display" style={{ fontSize: '2.1rem', fontWeight: 700 }}>{formatMoney(raised, symbol)}</div>
            <div className="small muted">из {formatMoney(goal, symbol)}</div>
          </div>
          <div className="slot-meter" style={{ marginTop: 10 }}><i style={{ width: `${pct}%` }} /></div>
          <div className="tiny dim">Собрано {pct.toFixed(0)}% · каждый донат идёт на организацию матчей, судейство и трансляции.</div>
        </div>
        <div className="card card--graphite card-pad">
          <div className="label mb-2">Как это работает</div>
          <ol className="small muted" style={{ paddingLeft: '1.15em', display: 'grid', gap: 8, listStyle: 'decimal' }}>
            <li>Вы выбираете сумму и назначаете донат (лига, команда или игрок).</li>
            <li>Сайт создаёт платёж и перенаправляет на защищённую страницу оплаты провайдера.</li>
            <li>После подтверждения оплаты статус обновляется (в продакшене — по webhook с проверкой подписи), а чек уходит на email.</li>
          </ol>
          <div className="alert alert--info" style={{ marginTop: 12 }}>
            <Info size={16} aria-hidden="true" /><span>В демо-режиме используется встроенный тестовый провайдер: реальные деньги не списываются.</span>
          </div>
        </div>
        <div className="card card--graphite card-pad">
          <div className="label mb-2">Другая поддержка</div>
          <p className="small muted" style={{ marginBottom: 10 }}>Хотите, чтобы ваш логотип появился на странице команды или игрока? Оформите спонсорство.</p>
          <Link href="/support?tab=sponsor" className="btn btn-outline btn-block">К спонсорству <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      </aside>
    </div>
  );
}

function SponsorForm({ limits, teams, players }: { limits: { teamMin: number; playerMin: number; maxMonths: number; symbol: string }; teams: TeamLite[]; players: PlayerLite[] }) {
  const [applicantName, setApplicantName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [targetType, setTargetType] = useState<'team' | 'player'>('team');
  const [targetId, setTargetId] = useState('');
  const [amount, setAmount] = useState('');
  const [months, setMonths] = useState('3');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState('');

  const min = targetType === 'team' ? limits.teamMin : limits.playerMin;
  const amountNum = Number(amount) || 0;
  const amountOk = amountNum >= min;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    setSuccess('');
    try {
      const res = await fetch('/api/sponsorship-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantName, company: company || null, contactEmail: email, contactPhone: phone || null,
          targetType, targetTeamId: targetType === 'team' ? Number(targetId) || null : null,
          targetPlayerId: targetType === 'player' ? Number(targetId) || null : null,
          amount: Number(amount), durationMonths: Number(months), message: message || null,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; fields?: Record<string, string>; message?: string };
      if (!res.ok) { setError(data.error ?? 'Не удалось отправить заявку.'); setFields(data.fields ?? {}); return; }
      setSuccess(data.message ?? 'Заявка отправлена!');
      setAmount(''); setMessage(''); setTargetId('');
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-2" style={{ alignItems: 'start' }}>
      <form onSubmit={submit} className="card card--cut card-pad" noValidate>
        <h2 className="display" style={{ fontSize: '1.8rem', marginBottom: 6 }}>Заявка на спонсорство</h2>
        <p className="small muted" style={{ marginBottom: 16 }}>
          Спонсорство — денежная поддержка команды или игрока. Вы оставляете заявку, администратор лиги связывается с вами, согласует сумму и срок,
          после чего логотип компании (или фото частного лица) появляется на странице объекта и в блоке «Наши спонсоры».
        </p>
        {success && <div className="alert alert--success mb-2" role="status"><CheckCircle2 size={17} aria-hidden="true" /><span>{success}</span></div>}
        {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}

        <div className="radio-cards mb-2">
          <label className="radio-card">
            <input type="radio" name="sp-target" checked={targetType === 'team'} onChange={() => { setTargetType('team'); setTargetId(''); }} />
            <span className="radio-card__body">
              <b><Building2 size={14} aria-hidden="true" style={{ display: 'inline', marginRight: 5 }} /> Команда</b>
              <span>Минимум {formatMoney(limits.teamMin, limits.symbol)} · логотип на странице команды</span>
            </span>
          </label>
          <label className="radio-card">
            <input type="radio" name="sp-target" checked={targetType === 'player'} onChange={() => { setTargetType('player'); setTargetId(''); }} />
            <span className="radio-card__body">
              <b><User size={14} aria-hidden="true" style={{ display: 'inline', marginRight: 5 }} /> Игрок</b>
              <span>Минимум {formatMoney(limits.playerMin, limits.symbol)} · логотип или фото на странице игрока</span>
            </span>
          </label>
        </div>

        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="sp-name">Имя / компания <span className="req">*</span></label>
            <input id="sp-name" className="input" value={applicantName} onChange={(e) => setApplicantName(e.target.value)} placeholder="Иван Иванов / ООО «Ромашка»" required maxLength={120} />
            {fields.applicantName && <span className="error-text">{fields.applicantName}</span>}
          </div>
          <div className="field">
            <label className="label" htmlFor="sp-company">Название бренда (для логотипа)</label>
            <input id="sp-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Как показать спонсора" maxLength={120} />
          </div>
          <div className="field">
            <label className="label" htmlFor="sp-email">Email <span className="req">*</span></label>
            <input id="sp-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            {fields.contactEmail && <span className="error-text">{fields.contactEmail}</span>}
          </div>
          <div className="field">
            <label className="label" htmlFor="sp-phone">Телефон</label>
            <input id="sp-phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+7 900 000-00-00" maxLength={40} />
          </div>
          <div className="field">
            <label className="label" htmlFor="sp-target-id">Объект спонсорства <span className="req">*</span></label>
            <select id="sp-target-id" className="select" value={targetId} onChange={(e) => setTargetId(e.target.value)} required>
              <option value="">— выберите {targetType === 'team' ? 'команду' : 'игрока'} —</option>
              {targetType === 'team'
                ? teams.map((t) => <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ''}</option>)
                : players.map((p) => <option key={p.id} value={p.id}>{p.name}{p.teamName ? ` · ${p.teamName}` : ' · свободный агент'}</option>)}
            </select>
            {fields.targetTeamId && <span className="error-text">{fields.targetTeamId}</span>}
            {fields.targetPlayerId && <span className="error-text">{fields.targetPlayerId}</span>}
          </div>
          <div className="field">
            <label className="label" htmlFor="sp-months">Срок, месяцев <span className="req">*</span></label>
            <select id="sp-months" className="select" value={months} onChange={(e) => setMonths(e.target.value)}>
              {Array.from({ length: limits.maxMonths }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>{m} {m === 1 ? 'месяц' : m < 5 ? 'месяца' : 'месяцев'}{m === 6 ? ' (2 сезона)' : ''}</option>
              ))}
            </select>
            <span className="hint">От 1 месяца до 2 сезонов (до {limits.maxMonths} месяцев).</span>
          </div>
          <div className="field">
            <label className="label" htmlFor="sp-amount">Сумма, {limits.symbol} <span className="req">*</span></label>
            <input id="sp-amount" className="input" type="number" min={min} step={1000} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`от ${formatNumber(min)}`} required aria-invalid={!!amount && !amountOk} />
            {amount !== '' && !amountOk && <span className="error-text">Минимальная сумма для этого объекта — {formatMoney(min, limits.symbol)}</span>}
            {fields.amount && <span className="error-text">{fields.amount}</span>}
          </div>
          <div className="field span-2">
            <label className="label" htmlFor="sp-message">Комментарий (необязательно)</label>
            <textarea id="sp-message" className="textarea" style={{ minHeight: 78 }} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Пожелания по размещению, ссылки, детали…" />
          </div>
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy} style={{ marginTop: 16 }}>
          {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Handshake size={18} aria-hidden="true" />} Отправить заявку на спонсорство
        </button>
        <p className="hint" style={{ marginTop: 10 }}>Заявка ни к чему не обязывает: сначала администратор свяжется с вами и согласует условия. Статусы заявки: новая → в переговорах → активна → завершена.</p>
      </form>

      <aside style={{ display: 'grid', gap: 16 }}>
        <div className="card card-pad">
          <div className="eyebrow">Что даёт спонсорство</div>
          <ul style={{ listStyle: 'none', display: 'grid', gap: 10, marginTop: 12 }}>
            {[
              'Логотип компании или фото частного лица на странице команды/игрока и в блоке «Наши спонсоры» на главной.',
              'Спонсорская подпись в карточке команды или игрока в течение всего срока договора.',
              'Автоматическое скрытие логотипа по окончании срока — без лишних напоминаний.',
              'Прямая связь с администратором лиги для согласования суммы и сроков (от 1 месяца до 2 сезонов).',
            ].map((t) => (
              <li key={t} className="small" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <CheckCircle2 size={16} aria-hidden="true" style={{ color: 'var(--green-400)', flex: 'none', marginTop: 2 }} /> <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card card--graphite card-pad">
          <div className="label mb-2">Минимальные суммы</div>
          <div className="flex justify-between items-center" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <span className="small">Спонсорство игрока</span><strong style={{ color: 'var(--silver-50)' }}>{formatMoney(limits.playerMin, limits.symbol)}</strong>
          </div>
          <div className="flex justify-between items-center" style={{ padding: '8px 0' }}>
            <span className="small">Спонсорство команды</span><strong style={{ color: 'var(--silver-50)' }}>{formatMoney(limits.teamMin, limits.symbol)}</strong>
          </div>
          <p className="hint" style={{ marginTop: 8 }}>Валюта и минимальные суммы настраиваются администратором лиги в «Досье».</p>
        </div>
      </aside>
    </div>
  );
}
