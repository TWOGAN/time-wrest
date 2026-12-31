'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CalendarRange, Handshake, Inbox, KeyRound, LayoutDashboard, Newspaper, Plug, ScrollText, Shield, SlidersHorizontal,
  Swords, Trophy, UserCog, Users, ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/format';
import { Avatar } from '@/components/Avatar';

const ICONS: Record<string, React.ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' }>> = {
  LayoutDashboard, Swords, Newspaper, Shield, Users, UserCog, KeyRound, Inbox, Trophy, Handshake, SlidersHorizontal, Plug, CalendarRange, ScrollText,
};

export interface AdminNavItem { href: string; label: string; icon: string; }

export function AdminShell({ user, nav, children }: {
  user: { displayName: string; adminLevel: string; adminLevelLabel: string; avatarUrl: string | null };
  nav: AdminNavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/admin';
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <div className="container" style={{ paddingTop: 24, paddingBottom: 56 }}>
      <div className="admin-shell">
        <aside className="admin-side">
          <div className="admin-side__title">Управление лигой</div>
          <nav className="admin-nav" aria-label="Разделы админ-панели">
            {nav.map((item) => {
              const Icon = ICONS[item.icon] ?? LayoutDashboard;
              return (
                <Link key={item.href} href={item.href} className={cn('admin-nav__link', isActive(item.href) && 'admin-nav__link--active')} aria-current={isActive(item.href) ? 'page' : undefined}>
                  <Icon size={16} aria-hidden="true" /> {item.label}
                </Link>
              );
            })}
          </nav>
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', padding: '12px 8px 4px' }}>
            <div className="flex items-center gap-2">
              <Avatar name={user.displayName} src={user.avatarUrl} size="xs" />
              <div style={{ minWidth: 0 }}>
                <div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.displayName}</div>
                <div className="tiny dim">{user.adminLevelLabel}</div>
              </div>
            </div>
            <Link href="/" className="link-arrow" style={{ marginTop: 10, fontSize: '0.76rem' }}><ExternalLink size={13} aria-hidden="true" /> На сайт</Link>
          </div>
        </aside>
        <div style={{ minWidth: 0 }}>{children}</div>
      </div>
    </div>
  );
}
