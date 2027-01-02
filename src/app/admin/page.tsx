import Link from 'next/link';
import { AlertCircle, ArrowRight, CalendarRange, Download, Inbox, Newspaper, Plus, ScrollText, ShieldAlert, Swords, Trophy, UserPlus, Users } from 'lucide-react';
import { guardAdminPage } from '@/lib/admin-guard';
import { hasPermission } from '@/lib/permissions';
import { all, get } from '@/lib/db';
import { getCurrentSeason, getUpcomingSeason, getArchiveList } from '@/lib/season';
import { formatDate, formatDateTimeShort, formatMoney, daysLeft, ADMIN_LEVEL_LABELS } from '@/lib/format';
import { firstParam, type SearchParams } from '@/lib/api';

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await guardAdminPage('news.manage');
  const sp = await searchParams;
  const denied = firstParam(sp.denied, '') === '1';
  const season = getCurrentSeason();
  const upcomingSeason = season ? null : getUpcomingSeason();
  const kpi = {
    users: get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c ?? 0,
    players: get<{ c: number }>('SELECT COUNT(*) AS c FROM players WHERE user_id IS NOT NULL')?.c ?? 0,
    teams: get<{ c: number }>("SELECT COUNT(*) AS c FROM teams WHERE status = 'active'")?.c ?? 0,
    matches: get<{ c: number }>("SELECT COUNT(*) AS c FROM matches WHERE status = 'completed' AND deleted_at IS NULL")?.c ?? 0,
    news: get<{ c: number }>('SELECT COUNT(*) AS c FROM news WHERE is_published = 1')?.c ?? 0,
    drafts: get<{ c: number }>('SELECT COUNT(*) AS c FROM news WHERE is_published = 0')?.c ?? 0,
    apps: get<{ c: number }>("SELECT COUNT(*) AS c FROM sponsorship_applications WHERE status IN ('new','negotiating')")?.c ?? 0,
    leagueApps: get<{ c: number }>("SELECT COUNT(*) AS c FROM league_applications WHERE status = 'new'")?.c ?? 0,
    donations: get<{ total: number }>("SELECT COALESCE(SUM(amount),0) AS total FROM donations WHERE status = 'paid'")?.total ?? 0,
  };
  const recentAudit = hasPermission(admin, 'audit.view')
    ? all<{ id: number; admin_name: string; action: string; summary: string; created_at: string; entity_type: string | null; entity_id: number | null }>(
      'SELECT id, admin_name, action, summary, created_at, entity_type, entity_id FROM audit_log ORDER BY id DESC LIMIT 6',
    )
    : [];
  const pendingApps = hasPermission(admin, 'sponsors.manage')
    ? all<{ id: number; applicant_name: string; company: string | null; target_type: string; amount: number; status: string; created_at: string }>(
      "SELECT id, applicant_name, company, target_type, amount, status, created_at FROM sponsorship_applications WHERE status IN ('new','negotiating') ORDER BY created_at DESC LIMIT 4",
    )
    : [];
  const archives = getArchiveList();
  const pendingMatches = get<{ c: number }>("SELECT COUNT(*) AS c FROM matches WHERE status = 'scheduled' AND deleted_at IS NULL")?.c ?? 0;

  const quickActions = [
    hasPermission(admin, 'applications.manage') && { href: '/admin/applications', label: 'Заявки в лигу', icon: Inbox },
    hasPermission(admin, 'news.manage') && { href: '/admin/news/new', label: 'Написать новость', icon: Newspaper },
    hasPermission(admin, 'matches.manage') && { href: '/admin/matches/new', label: 'Добавить матч', icon: Swords },
    hasPermission(admin, 'staff.manage') && { href: '/admin/staff?add=1', label: 'Добавить работника', icon: UserPlus },
    hasPermission(admin, 'sponsors.manage') && { href: '/admin/sponsors', label: 'Спонсоры и заявки', icon: Trophy },
  ].filter(Boolean) as Array<{ href: string; label: string; icon: typeof Newspaper }>;

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Админ-панель · {ADMIN_LEVEL_LABELS[admin.adminLevel ?? 'admin'] ?? 'Сотрудник'}</div>
          <h1 className="admin-title">Обзор лиги</h1>
          <div className="admin-sub">Здравствуйте, {admin.displayName}. Здесь всё, что происходит в «TIME WREST» прямо сейчас.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className="btn btn-outline btn-sm">Открыть сайт</Link>
          {hasPermission(admin, 'audit.view') && <a href="/api/admin/backup" className="btn btn-outline btn-sm" title="Скачать резервную копию базы данных (SQLite). Файлы загрузок /uploads сохраняются отдельно"><Download size={15} aria-hidden="true" /> Бэкап БД</a>}
          {hasPermission(admin, 'season.manage') && <Link href="/admin/seasons" className="btn btn-outline btn-sm"><CalendarRange size={15} aria-hidden="true" /> Сезоны и архив</Link>}
        </div>
      </div>

      {denied && (
        <div className="alert alert--warn mb-3" role="alert"><ShieldAlert size={18} aria-hidden="true" /><span>Недостаточно прав для открытия этого раздела. Показан обзор доступных вам инструментов.</span></div>
      )}

      <div className="kpi-grid mb-3">
        <div className="kpi"><b>{kpi.users}</b><span>Пользователей</span></div>
        <div className="kpi"><b>{kpi.players}</b><span>Игроков</span></div>
        <div className="kpi"><b>{kpi.teams}</b><span>Команд</span></div>
        <div className="kpi"><b>{kpi.matches}</b><span>Сыграно матчей</span></div>
        <div className="kpi"><b>{kpi.news}<small style={{ fontSize: '0.5em', color: 'var(--silver-400)' }}> / {kpi.drafts} черн.</small></b><span>Новостей</span></div>
        <div className="kpi"><b>{kpi.apps}</b><span>Заявок спонсоров в работе</span></div>
        <div className="kpi"><b>{kpi.leagueApps}</b><span>Новых заявок в лигу</span></div>
        <div className="kpi"><b>{formatMoney(kpi.donations)}</b><span>Собрано донатов</span></div>
        <div className="kpi"><b>{pendingMatches}</b><span>Запланировано матчей</span></div>
      </div>

      {quickActions.length > 0 && (
        <div className="admin-card">
          <div className="admin-card__title"><Plus size={17} aria-hidden="true" /> Быстрые действия</div>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((a) => (
              <Link key={a.href} href={a.href} className="btn btn-primary btn-sm"><a.icon size={15} aria-hidden="true" /> {a.label}</Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-2 mt-3" style={{ alignItems: 'start' }}>
        <div className="admin-card">
          <div className="admin-card__title"><Trophy size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Текущий сезон</div>
          {season ? (
            <>
              <div className="display" style={{ fontSize: '1.5rem', marginBottom: 4 }}>{season.name}</div>
              <div className="small muted" style={{ marginBottom: 10 }}>
                {formatDate(season.startsAt)} — {formatDate(season.endsAt)} · осталось {Math.max(0, daysLeft(season.endsAt))} дн. · статус: активен
              </div>
              <div className="slot-meter"><i style={{ width: `${Math.min(100, Math.max(0, 100 - (Math.max(0, daysLeft(season.endsAt)) / 90) * 100))}%` }} /></div>
              <p className="hint" style={{ marginTop: 8 }}>
                По окончании срока сезон автоматически архивируется: итоги сохраняются в архиве сезонов, победители получают трофеи, очки обнуляются и запускается новый сезон.
                {hasPermission(admin, 'season.manage') && <> Завершить сезон досрочно можно в разделе <Link href="/admin/seasons" style={{ textDecoration: 'underline' }}>«Сезоны и архив»</Link>.</>}
              </p>
              <div className="flex flex-wrap gap-2" style={{ marginTop: 10 }}>
                <Link href="/top" className="btn btn-outline btn-sm">Топы сезона</Link>
                <Link href="/modes" className="btn btn-outline btn-sm">Режимы и записи</Link>
              </div>
            </>
          ) : upcomingSeason ? (
            <>
              <div className="display" style={{ fontSize: '1.5rem', marginBottom: 4 }}>{upcomingSeason.name}</div>
              <div className="small muted" style={{ marginBottom: 10 }}>
                Сезон создан и ожидает запуска. Запустите его, чтобы открыть запись в режимы, матчи, вызовы команд и рейтинг.
              </div>
              {hasPermission(admin, 'season.manage') && (
                <Link href="/admin/seasons" className="btn btn-primary btn-sm"><CalendarRange size={15} aria-hidden="true" /> Запустить сезон</Link>
              )}
            </>
          ) : (
            <>
              <p className="small muted" style={{ marginBottom: 10 }}>Активного сезона нет. Создайте и запустите первый сезон в разделе «Сезоны и архив».</p>
              {hasPermission(admin, 'season.manage') && (
                <Link href="/admin/seasons" className="btn btn-primary btn-sm"><CalendarRange size={15} aria-hidden="true" /> Сезоны и архив</Link>
              )}
            </>
          )}
          <div className="divider" />
          <div className="small muted">В архиве сезонов: <strong style={{ color: 'var(--silver-50)' }}>{archives.length}</strong>. Последний чемпион: <strong style={{ color: 'var(--silver-50)' }}>{archives[0]?.snapshot.awards.teams[0]?.name ?? '—'}</strong>.</div>
        </div>

        <div className="admin-card">
          <div className="admin-card__title"><Users size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Заявки спонсоров в работе</div>
          {!hasPermission(admin, 'sponsors.manage') ? (
            <p className="small muted">Раздел спонсоров недоступен для вашей роли.</p>
          ) : pendingApps.length === 0 ? (
            <p className="small muted">Новых заявок нет. Все обращения обработаны.</p>
          ) : (
            <div className="mini-list">
              {pendingApps.map((a) => (
                <Link key={a.id} href="/admin/sponsors" className="mini-row">
                  <span className="mini-row__main">
                    <span className="mini-row__name">{a.applicant_name}</span>
                    <span className="mini-row__sub">{a.target_type === 'team' ? 'Команда' : 'Игрок'} · {formatDateTimeShort(a.created_at)}</span>
                  </span>
                  <span className="mini-row__pts">{formatMoney(a.amount)}<small>{a.status === 'new' ? 'новая' : 'переговоры'}</small></span>
                </Link>
              ))}
            </div>
          )}
          {hasPermission(admin, 'sponsors.manage') && (
            <Link href="/admin/sponsors" className="link-arrow" style={{ marginTop: 10, display: 'inline-flex' }}>Перейти к спонсорам <ArrowRight size={14} aria-hidden="true" /></Link>
          )}
        </div>
      </div>

      {hasPermission(admin, 'audit.view') && (
        <div className="admin-card" style={{ marginTop: 16 }}>
          <div className="admin-card__title"><ScrollText size={17} aria-hidden="true" style={{ color: 'var(--silver-300)' }} /> Последние действия администраторов</div>
          {recentAudit.length === 0 ? (
            <p className="small muted">Журнал аудита пока пуст.</p>
          ) : (
            <div>
              {recentAudit.map((a) => (
                <div key={a.id} className="revision-row">
                  <span style={{ minWidth: 0 }}><strong style={{ color: 'var(--silver-50)' }}>{a.admin_name}</strong> — {a.summary}</span>
                  <span className="tiny dim nowrap">{formatDateTimeShort(a.created_at)}</span>
                </div>
              ))}
            </div>
          )}
          <Link href="/admin/audit" className="link-arrow" style={{ marginTop: 10, display: 'inline-flex' }}>Весь журнал аудита <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
      )}
    </>
  );
}
