'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, X, Settings2 } from 'lucide-react';

interface Consent {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  ts: string;
}

const COOKIE_NAME = 'tv_consent';

function readConsent(): Consent | null {
  if (typeof document === 'undefined') return null;
  const raw = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE_NAME}=`));
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw.split('=').slice(1).join('='))) as Consent;
  } catch {
    return null;
  }
}

function visitorId(): string {
  try {
    let id = localStorage.getItem('tv_visitor');
    if (!id) {
      id = `v_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      localStorage.setItem('tv_visitor', id);
    }
    return id;
  } catch {
    return '';
  }
}

async function saveConsent(analytics: boolean, marketing: boolean): Promise<void> {
  const data: Consent = { necessary: true, analytics, marketing, ts: new Date().toISOString() };
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(data))}; max-age=${60 * 60 * 24 * 180}; path=/; SameSite=Lax`;
  document.documentElement.dataset.consent = analytics ? 'analytics' : 'necessary';
  try {
    await fetch('/api/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ necessary: true, analytics, marketing, visitorId: visitorId() }),
    });
  } catch {
    /* согласие уже сохранено в cookie; повторная отправка не критична */
  }
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const existing = readConsent();
    if (!existing) {
      const t = setTimeout(() => setVisible(true), 700);
      return () => clearTimeout(t);
    }
    document.documentElement.dataset.consent = existing.analytics ? 'analytics' : 'necessary';
    const openSettings = () => {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
      setSettingsOpen(true);
      setVisible(true);
    };
    window.addEventListener('tv:open-cookie-settings', openSettings);
    return () => window.removeEventListener('tv:open-cookie-settings', openSettings);
  }, []);

  if (!visible && !settingsOpen) return null;

  const acceptAll = async () => {
    await saveConsent(true, true);
    setSettingsOpen(false);
    setSaved(true);
    setTimeout(() => setVisible(false), 900);
  };

  const acceptNecessary = async () => {
    await saveConsent(false, false);
    setSettingsOpen(false);
    setSaved(true);
    setTimeout(() => setVisible(false), 900);
  };

  const saveCustom = async () => {
    await saveConsent(analytics, marketing);
    setSettingsOpen(false);
    setSaved(true);
    setTimeout(() => setVisible(false), 900);
  };

  return (
    <div className="cookie-banner" role="dialog" aria-live="polite" aria-label="Использование файлов cookie">
      {!settingsOpen ? (
        <>
          <div className="cookie-banner__content">
            <div className="cookie-banner__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Cookie size={18} aria-hidden="true" /> Мы используем cookie и обрабатываем данные
            </div>
            <p className="cookie-banner__text" style={{ marginTop: 4 }}>
              Обязательные cookie нужны для входа и безопасности. Аналитические и маркетинговые — только с вашего согласия.
              Подробнее — в <Link href="/privacy#cookies" style={{ textDecoration: 'underline' }}>политике конфиденциальности</Link> и{' '}
              <Link href="/consent" style={{ textDecoration: 'underline' }}>согласии на обработку данных</Link>.
              {saved && <span className="text-green"> Настройки сохранены.</span>}
            </p>
          </div>
          <div className="cookie-banner__actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={acceptAll}>Принять все</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={acceptNecessary}>Только необходимые</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAnalytics(false); setMarketing(false); setSettingsOpen(true); }}>
              <Settings2 size={15} aria-hidden="true" /> Настроить
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="cookie-banner__content">
            <div className="cookie-banner__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Settings2 size={18} aria-hidden="true" /> Настройки cookie
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setSettingsOpen(false)} aria-label="Закрыть настройки">
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              <label className="checkbox-row">
                <input type="checkbox" checked disabled />
                <span><strong>Необходимые</strong> — вход в аккаунт, безопасность, запоминание выбора. Всегда активны.</span>
              </label>
              <label className="checkbox-row">
                <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} />
                <span><strong>Аналитические</strong> — обезличенная статистика посещений, чтобы улучшать сайт.</span>
              </label>
              <label className="checkbox-row">
                <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
                <span><strong>Маркетинговые</strong> — персонализированные анонсы матчей и акций лиги.</span>
              </label>
            </div>
          </div>
          <div className="cookie-banner__actions" style={{ alignItems: 'flex-end' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={saveCustom}>Сохранить выбор</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={acceptAll}>Принять все</button>
          </div>
        </>
      )}
    </div>
  );
}
