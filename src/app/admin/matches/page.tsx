import Link from 'next/link';
import { Plus } from 'lucide-react';
import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { listModes } from '@/lib/modes';
import { listSeasons, getCurrentSeason } from '@/lib/season';
import { firstParam, type SearchParams } from '@/lib/api';
import { MatchesAdminList, type AdminMatchRow } from '@/components/admin/MatchesAdminList';

export const metadata = { title: 'Матчи и статистика' };

export default async function AdminMatchesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await guardAdminPage('matches.manage');
  const sp = await searchParams;
  const seasons = listSeasons();
  const modes = listModes();
  const current = getCurrentSeason();
  const seasonParam = firstParam(sp.season, String(current?.id ?? 'all'));
  const modeParam = firstParam(sp.mode, 'all');
  const statusParam = firstParam(sp.status, 'all');
  const deleted = firstParam(sp.deleted, '0') === '1';

  const where: string[] = [];
  const params: Array<string | number> = [];
  if (deleted) where.push('m.deleted_at IS NOT NULL'); else where.push('m.deleted_at IS NULL');
  if (seasonParam !== 'all') { where.push('m.season_id = ?'); params.push(Number(seasonParam) || 0); }
  if (modeParam !== 'all') { where.push('m.mode_id = ?'); params.push(Number(modeParam) || 0); }
  if (statusParam !== 'all') { where.push('m.status = ?'); params.push(statusParam); }

  const rows = all<{
    id: number; played_at: string; status: string; home_score: number; away_score: number; deleted_at: string | null;
    mode_name: string; season_name: string; tournament_title: string | null; home_name: string; away_name: string;
    revisions: number; last_rev_id: number | null;
  }>(
    `SELECT m.id, m.played_at, m.status, m.home_score, m.away_score, m.deleted_at,
            mo.name AS mode_name, s.name AS season_name, t.title AS tournament_title,
            ht.name AS home_name, at.name AS away_name,
            (SELECT COUNT(*) FROM match_revisions r WHERE r.match_id = m.id) AS revisions,
            (SELECT r.id FROM match_revisions r WHERE r.match_id = m.id ORDER BY r.id DESC LIMIT 1) AS last_rev_id
     FROM matches m JOIN modes mo ON mo.id = m.mode_id JOIN seasons s ON s.id = m.season_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN tournaments t ON t.id = m.tournament_id
     WHERE ${where.join(' AND ')}
     ORDER BY m.played_at DESC, m.id DESC LIMIT 200`,
    ...params,
  ).map<AdminMatchRow>((r) => ({
    id: r.id, playedAt: r.played_at, status: r.status, homeScore: r.home_score, awayScore: r.away_score,
    deletedAt: r.deleted_at, modeName: r.mode_name, seasonName: r.season_name, tournamentTitle: r.tournament_title,
    homeName: r.home_name, awayName: r.away_name, revisions: r.revisions, lastRevisionId: r.last_rev_id,
  }));

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Матч-центр</div>
          <h1 className="admin-title">Матчи и статистика</h1>
          <div className="admin-sub">Внесите результат матча — очки игроков и команд пересчитаются автоматически. Ошибочную статистику можно откатить.</div>
        </div>
        <Link href="/admin/matches/new" className="btn btn-primary"><Plus size={16} aria-hidden="true" /> Добавить матч</Link>
      </div>

      <form method="GET" action="/admin/matches" className="admin-card" style={{ marginBottom: 14 }}>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', alignItems: 'end' }}>
          <div className="field">
            <label className="label" htmlFor="f-season">Сезон</label>
            <select id="f-season" name="season" className="select" defaultValue={seasonParam}>
              <option value="all">Все сезоны</option>
              {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}{s.status === 'archived' ? ' (архив)' : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="f-mode">Режим</label>
            <select id="f-mode" name="mode" className="select" defaultValue={modeParam}>
              <option value="all">Все режимы</option>
              {modes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="f-status">Статус</label>
            <select id="f-status" name="status" className="select" defaultValue={statusParam}>
              <option value="all">Любой статус</option>
              <option value="completed">Завершённые</option>
              <option value="scheduled">Запланированные</option>
              <option value="cancelled">Отменённые</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="f-deleted">Корзина</label>
            <select id="f-deleted" name="deleted" className="select" defaultValue={deleted ? '1' : '0'}>
              <option value="0">Активные матчи</option>
              <option value="1">Удалённые (можно восстановить)</option>
            </select>
          </div>
          <div>
            <button type="submit" className="btn btn-outline">Применить фильтр</button>
          </div>
        </div>
      </form>

      <div className="admin-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="admin-card__title" style={{ marginBottom: 0 }}>{deleted ? 'Удалённые матчи' : 'Список матчей'} <span className="tag tag--silver">{rows.length}</span></div>
          <span className="tiny dim">Показаны последние 200 матчей по дате</span>
        </div>
        <MatchesAdminList rows={rows} allowManage />
      </div>
    </>
  );
}
