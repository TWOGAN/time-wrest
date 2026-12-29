'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, User, UserRound, HeartHandshake, AlertCircle,
} from 'lucide-react';

type Step = 'choose' | 'guest' | 'player' | 'staff-code' | 'staff-password';

interface Props {
  initialRole?: string;
  next?: string;
  demoHints: boolean;
}

function safeNext(next?: string): string | null {
  if (!next) return null;
  if (!next.startsWith('/') || next.startsWith('//')) return null;
  return next;
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let data: Record<string, unknown> = {};
  try { data = (await res.json()) as Record<string, unknown>; } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, data };
}

export function LoginFlow({ initialRole, next, demoHints }: Props) {
  const router = useRouter();
  const nextUrl = safeNext(next);
  const startStep: Step = initialRole === 'staff' ? 'staff-code' : initialRole === 'player' ? 'player' : initialRole === 'guest' ? 'guest' : 'choose';
  const [step, setStep] = useState<Step>(startStep);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [staffName, setStaffName] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function goStep(s: Step) {
    setStep(s);
    setError('');
    setFieldErrors({});
    setPassword('');
    setShowPw(false);
  }

  async function submitUserLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      const res = await postJson('/api/auth/login', { identifier, password });
      if (!res.ok) {
        setError(String(res.data.error ?? 'Не удалось войти.'));
        setFieldErrors((res.data.fields as Record<string, string>) ?? {});
        return;
      }
      const redirect = nextUrl ?? String(res.data.redirect ?? '/account');
      router.push(redirect);
      router.refresh();
    } catch {
      setError('Сеть недоступна. Проверьте подключение и попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      const res = await postJson('/api/auth/staff/code', { code });
      if (!res.ok) {
        setError(String(res.data.error ?? 'Код не подошёл.'));
        setFieldErrors((res.data.fields as Record<string, string>) ?? {});
        return;
      }
      setStaffName(String(res.data.displayName ?? 'Сотрудник'));
      setPassword('');
      setStep('staff-password');
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  async function submitStaffLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      const res = await postJson('/api/auth/staff/login', { identifier, password });
      if (!res.ok) {
        setError(String(res.data.error ?? 'Не удалось войти.'));
        setFieldErrors((res.data.fields as Record<string, string>) ?? {});
        if (res.status === 400 && String(res.data.error ?? '').includes('шаг 1')) goStep('staff-code');
        return;
      }
      router.push(nextUrl ?? String(res.data.redirect ?? '/admin'));
      router.refresh();
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  function fill(email: string, pw: string, target: 'guest' | 'player' | 'staff') {
    if (target === 'staff') {
      goStep('staff-code');
      return;
    }
    setIdentifier(email);
    setPassword(pw);
    setStep(target);
    setError('');
  }

  return (
    <div className="grid grid-2" style={{ gap: 'clamp(18px, 3vw, 34px)', alignItems: 'start' }}>
      <div>
        <div className="eyebrow">Вход в лигу</div>
        <h1 className="section-title" style={{ marginTop: 10 }}>Кто вы <em>сегодня</em>?</h1>
        <p className="lead" style={{ marginTop: 12, maxWidth: 480 }}>
          Выберите роль: болельщик-гость, игрок или работник лиги. Возможности аккаунта зависят от роли — её всегда можно расширить.
        </p>

        <div className="grid" style={{ gap: 10, marginTop: 22 }}>
          <button type="button" className={`card card-pad card-hover`} onClick={() => goStep('guest')} style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', display: 'flex', gap: 14, alignItems: 'center', borderColor: step === 'guest' ? 'var(--burgundy-400)' : undefined }}>
            <span style={{ display: 'inline-flex', width: 46, height: 46, alignItems: 'center', justifyContent: 'center', background: 'rgba(75,139,255,0.16)', color: 'var(--blue-300)', flex: 'none' }}><HeartHandshake size={22} aria-hidden="true" /></span>
            <span style={{ flex: 1 }}>
              <b className="display" style={{ display: 'block', fontSize: '1.25rem', letterSpacing: '0.05em' }}>Гость · болельщик</b>
              <span className="small muted">Новости, лайки, донаты и спонсорство. Своя регистрация.</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className={`card card-pad card-hover`} onClick={() => goStep('player')} style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', display: 'flex', gap: 14, alignItems: 'center', borderColor: step === 'player' ? 'var(--burgundy-400)' : undefined }}>
            <span style={{ display: 'inline-flex', width: 46, height: 46, alignItems: 'center', justifyContent: 'center', background: 'rgba(194,27,60,0.2)', color: 'var(--burgundy-300)', flex: 'none' }}><UserRound size={22} aria-hidden="true" /></span>
            <span style={{ flex: 1 }}>
              <b className="display" style={{ display: 'block', fontSize: '1.25rem', letterSpacing: '0.05em' }}>Игрок</b>
              <span className="small muted">Всё для гостя + команда, статистика, трофеи и место в рейтинге.</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>

        <div style={{ marginTop: 18, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          Вы работник лиги?{' '}
          <button type="button" onClick={() => goStep('staff-code')} style={{ background: 'none', border: 0, padding: 0, color: 'var(--silver-100)', textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer', font: 'inherit' }}>
            Вход для работников — по одноразовому коду
          </button>
        </div>

        {demoHints && (
          <div className="card card--graphite card-pad" style={{ marginTop: 22 }}>
            <div className="tag tag--amber" style={{ marginBottom: 8 }}>Демо-режим</div>
            <div className="small muted" style={{ marginBottom: 10 }}>Тестовые аккаунты для знакомства с сайтом (в продакшене подсказки отключены):</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => fill('guest@timewrest.ru', 'Guest123!', 'guest')}>Гость</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => fill('player@timewrest.ru', 'Player123!', 'player')}>Игрок · капитан «Шторма»</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => fill('free@timewrest.ru', 'Player123!', 'player')}>Свободный агент</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => goStep('staff-code')}>Работник лиги</button>
            </div>
            <p className="tiny dim" style={{ marginTop: 10 }}>
              Пароли: гость — Guest123!, игроки — Player123!. Для сотрудников сначала введите одноразовый код (он указан в README и в файле <code>data/seed-credentials.txt</code>), затем логин и пароль: admin / Admin123! или moderator / Moder123!.
            </p>
          </div>
        )}
      </div>

      <div className="card card--cut card-pad" style={{ padding: 'clamp(20px, 3vw, 32px)' }}>
        {step === 'choose' && (
          <div>
            <div className="eyebrow">Инструкция</div>
            <h2 className="display" style={{ fontSize: '1.9rem', margin: '10px 0 12px' }}>Начните с роли</h2>
            <ol style={{ paddingLeft: '1.2em', color: 'var(--silver-200)', display: 'grid', gap: 10, fontSize: '0.93rem' }}>
              <li><strong>Гость</strong> — регистрируется сам, смотрит новости, ставит лайки, поддерживает лигу донатом или спонсорством.</li>
              <li><strong>Игрок</strong> — регистрируется сам, получает спортивный профиль, создаёт команду или вступает в существующую.</li>
              <li><strong>Работник</strong> — учётную запись создаёт администратор. Вход: одноразовый код → логин и пароль.</li>
            </ol>
            <div className="alert alert--info" style={{ marginTop: 18 }}>
              <span>Нет аккаунта? <Link href="/register?role=player" style={{ textDecoration: 'underline' }}>Регистрация игрока</Link> или <Link href="/register?role=guest" style={{ textDecoration: 'underline' }}>регистрация болельщика</Link>.</span>
            </div>
          </div>
        )}

        {(step === 'guest' || step === 'player') && (
          <form onSubmit={submitUserLogin} noValidate>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => goStep('choose')} style={{ marginLeft: -10 }}>
              <ArrowLeft size={15} aria-hidden="true" /> К выбору роли
            </button>
            <h2 className="display" style={{ fontSize: '1.9rem', margin: '8px 0 4px' }}>
              {step === 'guest' ? 'Вход для гостя' : 'Вход для игрока'}
            </h2>
            <p className="small muted" style={{ marginBottom: 16 }}>
              {step === 'guest' ? 'Болельщик: лайки, донаты, спонсорство.' : 'Игрок: команда, статистика, рейтинг, трофеи.'}
            </p>
            {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}
            <div className="field mb-2">
              <label className="label" htmlFor="login-identifier">Email</label>
              <input id="login-identifier" className="input" type="email" autoComplete="email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@example.com" required aria-invalid={!!fieldErrors.identifier} />
            </div>
            <div className="field mb-2">
              <label className="label" htmlFor="login-password">Пароль</label>
              <div style={{ position: 'relative' }}>
                <input id="login-password" className="input" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ paddingRight: 44 }} aria-invalid={!!fieldErrors.password} />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Скрыть пароль' : 'Показать пароль'} style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: 'var(--silver-400)', cursor: 'pointer', padding: 8, display: 'inline-flex' }}>
                  {showPw ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 mb-3" style={{ flexWrap: 'wrap' }}>
              <Link href="/forgot-password" className="small" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>Забыли пароль?</Link>
            </div>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
              {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <User size={18} aria-hidden="true" />} Войти
            </button>
            <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
              Нет аккаунта? <Link href={`/register?role=${step}`} style={{ textDecoration: 'underline' }}>{step === 'guest' ? 'Зарегистрироваться как гость' : 'Зарегистрироваться как игрок'}</Link>
            </p>
          </form>
        )}

        {step === 'staff-code' && (
          <form onSubmit={submitCode} noValidate>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => goStep('choose')} style={{ marginLeft: -10 }}>
              <ArrowLeft size={15} aria-hidden="true" /> Назад
            </button>
            <div className="eyebrow" style={{ marginTop: 8 }}>Шаг 1 из 2 · Для работников</div>
            <h2 className="display" style={{ fontSize: '1.9rem', margin: '8px 0 4px' }}>Одноразовый код</h2>
            <p className="small muted" style={{ marginBottom: 16 }}>
              Код генерирует система и привязывает к конкретному сотруднику. Он действует до первого успешного входа. Затем потребуются логин и пароль.
            </p>
            {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}
            <div className="field mb-3">
              <label className="label" htmlFor="staff-code">Код работника</label>
              <input id="staff-code" className="input mono" style={{ letterSpacing: '0.12em', textTransform: 'uppercase', fontSize: '1.05rem' }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="TW-XXXX-XXXX" autoComplete="one-time-code" required aria-invalid={!!fieldErrors.code} autoFocus />
              <span className="hint">Нет кода? Его выдаёт суперадминистратор в разделе «Сотрудники» или капитан лиги.</span>
            </div>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy || code.trim().length < 4}>
              {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />} Проверить код
            </button>
          </form>
        )}

        {step === 'staff-password' && (
          <form onSubmit={submitStaffLogin} noValidate>
            <div className="eyebrow" style={{ marginTop: 8 }}>Шаг 2 из 2 · Для работников</div>
            <h2 className="display" style={{ fontSize: '1.9rem', margin: '8px 0 4px' }}>Вход сотрудника</h2>
            <div className="alert alert--success" style={{ marginBottom: 14 }}>
              <ShieldCheck size={17} aria-hidden="true" /> <span>Код принят: <strong>{staffName}</strong>. Осталось ввести логин и пароль.</span>
            </div>
            {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}
            <div className="field mb-2">
              <label className="label" htmlFor="staff-login">Логин или email</label>
              <input id="staff-login" className="input" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="admin" required autoFocus />
            </div>
            <div className="field mb-3">
              <label className="label" htmlFor="staff-password">Пароль</label>
              <div style={{ position: 'relative' }}>
                <input id="staff-password" className="input" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ paddingRight: 44 }} />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Скрыть пароль' : 'Показать пароль'} style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: 'var(--silver-400)', cursor: 'pointer', padding: 8, display: 'inline-flex' }}>
                  {showPw ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
              {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />} Войти в панель управления
            </button>
            <p className="hint" style={{ marginTop: 12 }}>Код будет погашен после успешного входа. Тикет действует 5 минут — если время вышло, начните заново.</p>
          </form>
        )}
      </div>
    </div>
  );
}
