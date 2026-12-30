'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, UserPlus } from 'lucide-react';

type Role = 'guest' | 'player';

interface Props {
  initialRole: Role;
  next?: string;
}

const POSITIONS: Array<[string, string]> = [
  ['MID', 'Полузащитник'],
  ['FWD', 'Нападающий'],
  ['DEF', 'Защитник'],
  ['GK', 'Вратарь'],
];

function ageFrom(dateStr: string): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

export function RegisterForm({ initialRole, next }: Props) {
  const router = useRouter();
  const [role, setRole] = useState<Role>(initialRole);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [position, setPosition] = useState('MID');
  const [birthDate, setBirthDate] = useState('');
  const [parentalConsent, setParentalConsent] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeData, setAgreeData] = useState(false);
  const [captchaQuestion, setCaptchaQuestion] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    try {
      const res = await fetch('/api/captcha', { cache: 'no-store' });
      const data = (await res.json()) as { question?: string; token?: string };
      setCaptchaQuestion(data.question ?? '');
      setCaptchaToken(data.token ?? '');
      setCaptchaAnswer('');
    } catch {
      setCaptchaQuestion('Не удалось загрузить вопрос — нажмите «Обновить»');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => { void loadCaptcha(); }, [loadCaptcha]);

  const age = ageFrom(birthDate);
  const isMinor = age !== null && age < 18;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setFields({});
    if (password !== confirm) {
      setFields({ confirm: 'Пароли не совпадают' });
      setError('Пароли не совпадают.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role, displayName, email, password, position: role === 'player' ? position : null,
          birthDate: birthDate || null, parentalConsent: isMinor ? parentalConsent : false,
          captchaToken, captchaAnswer, agreeTerms, agreeData,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; fields?: Record<string, string>; redirect?: string };
      if (!res.ok) {
        setError(data.error ?? 'Не удалось завершить регистрацию.');
        setFields(data.fields ?? {});
        if (data.fields?.captchaAnswer || data.error?.toLowerCase().includes('капч') || data.error?.includes('проверочный')) void loadCaptcha();
        return;
      }
      const target = next && next.startsWith('/') && !next.startsWith('//') ? next : (data.redirect ?? '/account');
      router.push(target);
      router.refresh();
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card card--cut card-pad" style={{ padding: 'clamp(20px, 3vw, 32px)' }}>
      <div className="radio-cards mb-3">
        <label className="radio-card">
          <input type="radio" name="role" checked={role === 'guest'} onChange={() => setRole('guest')} />
          <span className="radio-card__body">
            <b>Гость · болельщик</b>
            <span>Лайки, донаты, спонсорство. Можно позже стать игроком в аккаунте.</span>
          </span>
        </label>
        <label className="radio-card">
          <input type="radio" name="role" checked={role === 'player'} onChange={() => setRole('player')} />
          <span className="radio-card__body">
            <b>Игрок</b>
            <span>Спортивный профиль, команда, статистика, рейтинг и трофеи.</span>
          </span>
        </label>
      </div>

      {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}

      <div className="form-grid">
        <div className="field span-2">
          <label className="label" htmlFor="reg-name">Имя и фамилия <span className="req">*</span></label>
          <input id="reg-name" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Например, Иван Петров" autoComplete="name" required aria-invalid={!!fields.displayName} maxLength={50} />
          {fields.displayName && <span className="error-text">{fields.displayName}</span>}
        </div>
        <div className="field">
          <label className="label" htmlFor="reg-email">Email <span className="req">*</span></label>
          <input id="reg-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required aria-invalid={!!fields.email} />
          {fields.email && <span className="error-text">{fields.email}</span>}
        </div>
        <div className="field">
          <label className="label" htmlFor="reg-birth">Дата рождения</label>
          <input id="reg-birth" className="input" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} max="2020-12-31" min="1920-01-01" />
          <span className="hint">Необязательно. Нужна для правила о согласии родителей до 18 лет.</span>
        </div>
        <div className="field">
          <label className="label" htmlFor="reg-pass">Пароль <span className="req">*</span></label>
          <input id="reg-pass" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Минимум 8 символов, буквы и цифры" autoComplete="new-password" required aria-invalid={!!fields.password || !!fields._} />
          {fields.password && <span className="error-text">{fields.password}</span>}
        </div>
        <div className="field">
          <label className="label" htmlFor="reg-pass2">Повторите пароль <span className="req">*</span></label>
          <input id="reg-pass2" className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required aria-invalid={!!fields.confirm} />
          {fields.confirm && <span className="error-text">{fields.confirm}</span>}
        </div>
        {role === 'player' && (
          <div className="field">
            <label className="label" htmlFor="reg-position">Позиция на поле</label>
            <select id="reg-position" className="select" value={position} onChange={(e) => setPosition(e.target.value)}>
              {POSITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <span className="hint">Позицию и номер можно изменить в личном кабинете.</span>
          </div>
        )}
      </div>

      {isMinor && (
        <label className="checkbox-row" style={{ marginTop: 14, padding: '10px 12px', border: '1px solid rgba(242,184,75,.4)', background: 'rgba(242,184,75,.08)' }}>
          <input type="checkbox" checked={parentalConsent} onChange={(e) => setParentalConsent(e.target.checked)} required />
          <span>Мне меньше 18 лет, и у меня есть <strong>согласие родителей (законных представителей)</strong> на участие и обработку персональных данных.</span>
        </label>
      )}

      <div style={{ marginTop: 16, padding: '12px 14px', border: '1px solid var(--border)', background: 'rgba(255,255,255,.03)' }}>
        <div className="label" style={{ marginBottom: 8 }}>Проверка, что вы не робот <span className="req">*</span></div>
        <div className="flex flex-wrap items-center gap-2">
          <span style={{ fontWeight: 600, color: 'var(--silver-50)', minWidth: 150 }}>
            {captchaLoading ? 'Загрузка…' : captchaQuestion || '—'}
          </span>
          <input className="input" style={{ width: 110 }} value={captchaAnswer} onChange={(e) => setCaptchaAnswer(e.target.value)} placeholder="Ответ" inputMode="numeric" aria-label="Ответ на проверочный вопрос" aria-invalid={!!fields.captchaAnswer} required />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadCaptcha()} aria-label="Обновить вопрос">
            <RefreshCw size={15} aria-hidden="true" /> Другой вопрос
          </button>
        </div>
        {fields.captchaAnswer && <span className="error-text">{fields.captchaAnswer}</span>}
      </div>

      <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
        <label className="checkbox-row">
          <input type="checkbox" checked={agreeTerms} onChange={(e) => setAgreeTerms(e.target.checked)} required />
          <span>Принимаю <Link href="/terms" target="_blank" style={{ textDecoration: 'underline' }}>пользовательское соглашение</Link> и <Link href="/rules" target="_blank" style={{ textDecoration: 'underline' }}>правила лиги</Link>. <span className="req">*</span></span>
        </label>
        <label className="checkbox-row">
          <input type="checkbox" checked={agreeData} onChange={(e) => setAgreeData(e.target.checked)} required />
          <span>Даю <Link href="/consent" target="_blank" style={{ textDecoration: 'underline' }}>согласие на обработку персональных данных</Link> в соответствии с <Link href="/privacy" target="_blank" style={{ textDecoration: 'underline' }}>политикой конфиденциальности</Link>. <span className="req">*</span></span>
        </label>
        {(fields.agreeTerms || fields.agreeData) && <span className="error-text">{fields.agreeTerms ?? fields.agreeData}</span>}
      </div>

      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy} style={{ marginTop: 18 }}>
        {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : role === 'player' ? <UserPlus size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
        {role === 'player' ? 'Зарегистрироваться как игрок' : 'Зарегистрироваться как гость'}
      </button>
      <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
        Уже есть аккаунт? <Link href="/login" style={{ textDecoration: 'underline' }}>Войти</Link>
      </p>
    </form>
  );
}
