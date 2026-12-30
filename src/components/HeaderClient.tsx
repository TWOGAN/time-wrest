'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { ChevronDown, LogOut, Menu, Shield, User, X } from 'lucide-react';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { SupportButton } from './SupportButton';
import { cn } from '@/lib/format';

export interface HeaderUser {
  id: number;
  displayName: string;
  role: string;
  adminLevel: string | null;
  avatarUrl: string | null;
  isStaff: boolean;
  isCaptain: boolean;
  badgeCount: number;
}

const NAV = [
  { href: '/', label: 'Главная' },
  { href: '/news', label: 'Новости' },
  { href: '/modes', label: 'Режимы' },
  { href: '/top', label: 'Топы' },
  { href: '/matches', label: 'Матчи' },
];

export function HeaderClient({ user }: { user: HeaderUser | null }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mobileOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch { /* ignore */ }
    setMobileOpen(false);
    setMenuOpen(false);
    router.push('/');
    router.refresh();
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Logo />
          <nav className="main-nav" aria-label="Основная навигация">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cn('nav-link', isActive(n.href) && 'nav-link--active')} aria-current={isActive(n.href) ? 'page' : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <Link href="/rules" className={cn('header-rules', isActive('/rules') && 'header-rules--active')}>Правила</Link>
            <SupportButton className="header-support" label="Поддержать" />
            {user ? (
              <div ref={menuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="account-chip"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                >
                  <Avatar name={user.displayName} src={user.avatarUrl} size="xs" />
                  <span className="account-chip__name">{user.displayName.split(' ')[0]}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                  {user.badgeCount > 0 && <span className="badge-count account-chip__dot">{user.badgeCount}</span>}
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    style={{
                      position: 'absolute', right: 0, top: 'calc(100% + 8px)', minWidth: 230, zIndex: 70,
                      background: 'linear-gradient(160deg, #1a1c20, #111214 70%)', border: '1px solid var(--border-strong)',
                      boxShadow: '0 30px 60px -20px rgba(0,0,0,.9)', padding: '8px',
                    }}
                  >
                    <div style={{ padding: '6px 10px 10px', borderBottom: '1px solid var(--border)', marginBottom: 6 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--silver-50)' }}>{user.displayName}</div>
                      <div className="tiny dim">{user.role === 'admin' ? 'Сотрудник лиги' : user.role === 'player' ? 'Игрок' : 'Гость'}</div>
                    </div>
                    <Link href="/account" role="menuitem" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => setMenuOpen(false)}>
                      <User size={16} aria-hidden="true" /> Личный кабинет {user.badgeCount > 0 && <span className="badge-count" style={{ marginLeft: 'auto' }}>{user.badgeCount}</span>}
                    </Link>
                    {user.isStaff && (
                      <Link href="/admin" role="menuitem" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => setMenuOpen(false)}>
                        <Shield size={16} aria-hidden="true" /> Админ-панель
                      </Link>
                    )}
                    <button type="button" role="menuitem" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', color: '#ff9aa4' }} onClick={logout}>
                      <LogOut size={16} aria-hidden="true" /> Выйти
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <Link href="/login" className="btn btn-outline btn-sm">Войти</Link>
                <Link href="/register" className="btn btn-silver btn-sm" style={{ display: 'none' }}>Регистрация</Link>
              </>
            )}
            <button type="button" className="burger" onClick={() => setMobileOpen((v) => !v)} aria-label={mobileOpen ? 'Закрыть меню' : 'Открыть меню'} aria-expanded={mobileOpen}>
              {mobileOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && mounted && createPortal(
        <div className="mobile-menu" role="dialog" aria-modal="true" aria-label="Меню сайта">
          <div className="container" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <nav className="mobile-menu__nav" aria-label="Мобильная навигация">
              {NAV.map((n, i) => (
                <Link key={n.href} href={n.href} className="mobile-menu__link" onClick={() => setMobileOpen(false)}>
                  {n.label} <span>0{i + 1}</span>
                </Link>
              ))}
            </nav>
            <div className="mobile-menu__extra">
              <Link href="/rules" onClick={() => setMobileOpen(false)}>Правила лиги</Link>
            </div>
            <div className="mobile-menu__footer">
              <SupportButton className="btn-block" label="Поддержать лигу" />
              {user ? (
                <>
                  <Link href="/account" className="btn btn-outline btn-block" onClick={() => setMobileOpen(false)}>
                    <User size={16} aria-hidden="true" /> Личный кабинет
                  </Link>
                  {user.isStaff && (
                    <Link href="/admin" className="btn btn-outline btn-block" onClick={() => setMobileOpen(false)}>
                      <Shield size={16} aria-hidden="true" /> Админ-панель
                    </Link>
                  )}
                  <button type="button" className="btn btn-ghost btn-block" onClick={logout}>
                    <LogOut size={16} aria-hidden="true" /> Выйти
                  </button>
                </>
              ) : (
                <div className="grid grid-2" style={{ gap: 8 }}>
                  <Link href="/login" className="btn btn-outline btn-block" onClick={() => setMobileOpen(false)}>Войти</Link>
                  <Link href="/register" className="btn btn-silver btn-block" onClick={() => setMobileOpen(false)}>Регистрация</Link>
                </div>
              )}
              <div className="tiny dim" style={{ textAlign: 'center' }}>
                TIME WREST · Футбольная лига
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
