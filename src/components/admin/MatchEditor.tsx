'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowLeft, CheckCircle2, History, Loader2, RotateCcw, Save, Star, Trash2, Users, Wand2,
} from 'lucide-react';
import { validateMatch, type EventType, type LineupEntry } from '@/lib/scoring';
import { cn, formatDateTime, formatSigned, fromLocalInput, toLocalInput, POSITION_SHORT } from '@/lib/format';
import { Avatar } from '@/components/Avatar';
import { apiCall } from '@/components/account/shared';

export interface EditorRosterPlayer { playerId: number; name: string; position: string; number: number | null; avatarUrl: string | null; }
export interface EditorSeason { id: number; name: string; status: string; }
export interface EditorMode { id: number; name: string; slug: string; }
export interface EditorTournament { id: number; title: string; seasonId: number; month: string; status: string; }
export interface EditorTeam { id: number; name: string; logoUrl: string | null; city: string | null; }
export interface EditorRevision { id: number; version: number; action: string; createdAt: string; createdByName: string | null; }
export interface EditorInitial {
  seasonId: number;
  modeId: number;
  tournamentId: number | null;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  playedAt: string;
  venue: string;
  videoUrl: string;
  note: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  mvpPlayerId: number | null;
  lineups: Array<{ playerId: number; teamId: number; isStarter: boolean }>;
  events: Array<{ teamId: number; playerId: number; type: EventType }>;
}

interface Props {
  matchId?: number;
  initial: EditorInitial;
  seasons: EditorSeason[];
  modes: EditorMode[];
  tournaments: EditorTournament[];
  teams: EditorTeam[];
  rosters: Record<string, EditorRosterPlayer[]>;
  revisions: EditorRevision[];
  pointsSummary?: { home: number; away: number; homeBreakdown: Record<string, number>; awayBreakdown: Record<string, number> } | null;
  pointsLabels?: Record<string, string>;
}

type LineupRole = 'starter' | 'sub' | 'out';
interface StatLine { goals: number; assists: number; yellow: number; red: number; }

const STAT_KEYS: Array<{ key: keyof StatLine; label: string }> = [
  { key: 'goals', label: 'Голы' },
  { key: 'assists', label: 'Ассисты' },
  { key: 'yellow', label: 'ЖК' },
  { key: 'red', label: 'КК' },
];

const REVISION_ACTION: Record<string, string> = { create: 'создание', update: 'изменение', rollback: 'откат', delete: 'удаление' };

export function MatchEditor({ matchId, initial, seasons, modes, tournaments, teams, rosters, revisions, pointsSummary, pointsLabels = {} }: Props) {
  const router = useRouter();
  const isEdit = !!matchId;

  const [seasonId, setSeasonId] = useState(initial.seasonId);
  const [modeId, setModeId] = useState(initial.modeId);
  const [tournamentId, setTournamentId] = useState<number | ''>(initial.tournamentId ?? '');
  const [homeTeamId, setHomeTeamId] = useState<number | ''>(initial.homeTeamId || '');
  const [awayTeamId, setAwayTeamId] = useState<number | ''>(initial.awayTeamId || '');
  const [homeScore, setHomeScore] = useState(String(initial.homeScore));
  const [awayScore, setAwayScore] = useState(String(initial.awayScore));
  const [playedAt, setPlayedAt] = useState(initial.playedAt ? toLocalInput(initial.playedAt) : toLocalInput(new Date().toISOString()));
  const [venue, setVenue] = useState(initial.venue);
  const [videoUrl, setVideoUrl] = useState(initial.videoUrl);
  const [note, setNote] = useState(initial.note);
  const [status, setStatus] = useState<'scheduled' | 'completed' | 'cancelled'>(initial.status);
  const [mvp, setMvp] = useState<number | ''>(initial.mvpPlayerId ?? '');
  const [roles, setRoles] = useState<Record<number, LineupRole>>(() => {
    const r: Record<number, LineupRole> = {};
    for (const l of initial.lineups) r[l.playerId] = l.isStarter ? 'starter' : 'sub';
    return r;
  });
  const [stats, setStats] = useState<Record<number, StatLine>>(() => {
    const s: Record<number, StatLine> = {};
    for (const e of initial.events) {
      const cur = s[e.playerId] ?? { goals: 0, assists: 0, yellow: 0, red: 0 };
      if (e.type === 'goal') cur.goals++;
      else if (e.type === 'assist') cur.assists++;
      else if (e.type === 'yellow') cur.yellow++;
      else cur.red++;
      s[e.playerId] = cur;
    }
    return s;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [lineupError, setLineupError] = useState('');

  const modeSlug = modes.find((m) => m.id === modeId)?.slug ?? 'game';
  const isTournament = modeSlug === 'tournament';
  const seasonTournaments = useMemo(() => tournaments.filter((t) => t.seasonId === seasonId), [tournaments, seasonId]);
  const activeTeams = teams;
  const homeRoster = homeTeamId ? rosters[String(homeTeamId)] ?? [] : [];
  const awayRoster = awayTeamId ? rosters[String(awayTeamId)] ?? [] : [];
  const homeTeam = teams.find((t) => t.id === homeTeamId);
  const awayTeam = teams.find((t) => t.id === awayTeamId);

  const homeRoleCounts = countRoles(homeRoster, roles);
  const awayRoleCounts = countRoles(awayRoster, roles);

  const homeGoals = sumStat(homeRoster, roles, stats, 'goals');
  const awayGoals = sumStat(awayRoster, roles, stats, 'goals');
  const homeAssists = sumStat(homeRoster, roles, stats, 'assists');
  const awayAssists = sumStat(awayRoster, roles, stats, 'assists');

  const hs = Number(homeScore) || 0;
  const as = Number(awayScore) || 0;

  const { lineups, events, errors } = useMemo(() => {
    const ln: LineupEntry[] = [];
    const ev: Array<{ teamId: number; playerId: number; type: EventType }> = [];
    for (const [teamId, roster] of [[homeTeamId, homeRoster], [awayTeamId, awayRoster]] as Array<[number | '', EditorRosterPlayer[]]>) {
      if (!teamId) continue;
      for (const p of roster) {
        const role = roles[p.playerId];
        if (role === 'starter' || role === 'sub') {
          ln.push({ playerId: p.playerId, teamId, isStarter: role === 'starter', position: p.position });
          const st = stats[p.playerId];
          if (st) {
            for (let i = 0; i < st.goals; i++) ev.push({ teamId, playerId: p.playerId, type: 'goal' });
            for (let i = 0; i < st.assists; i++) ev.push({ teamId, playerId: p.playerId, type: 'assist' });
            for (let i = 0; i < st.yellow; i++) ev.push({ teamId, playerId: p.playerId, type: 'yellow' });
            for (let i = 0; i < st.red; i++) ev.push({ teamId, playerId: p.playerId, type: 'red' });
          }
        }
      }
    }
    const baseErrors: string[] = [];
    if (!homeTeamId || !awayTeamId) baseErrors.push('Выберите обе команды матча.');
    let validation: string[] = [];
    if (status === 'completed' && homeTeamId && awayTeamId) {
      validation = validateMatch({
        homeTeamId: Number(homeTeamId), awayTeamId: Number(awayTeamId), homeScore: hs, awayScore: as,
        mvpPlayerId: mvp === '' ? null : Number(mvp), lineups: ln, events: ev,
      });
    }
    return { lineups: ln, events: ev, errors: [...baseErrors, ...validation] };
  }, [homeTeamId, awayTeamId, homeRoster, awayRoster, roles, stats, status, hs, as, mvp]);

  function setRole(teamId: number | '', roster: EditorRosterPlayer[], playerId: number, next: LineupRole) {
    const current = roles[playerId] ?? 'out';
    if (current === next) return;
    const counts = countRoles(roster, roles);
    if (next === 'starter' && counts.starter >= 6) { setLineupError('В основе уже 6 игроков. Переведите кого-то в запасные или исключите из заявки.'); return; }
    if (next === 'sub' && counts.sub >= 2) { setLineupError('В заявке уже 2 запасных. Больше двух запасных по регламенту нельзя.'); return; }
    setLineupError('');
    setRoles((prev) => {
      const copy = { ...prev };
      if (next === 'out') {
        delete copy[playerId];
        setStats((s) => { const ns = { ...s }; delete ns[playerId]; return ns; });
      } else {
        copy[playerId] = next;
      }
      return copy;
    });
    if (next === 'out' && mvp === playerId) setMvp('');
  }

  function autoLineup(teamId: number | '', roster: EditorRosterPlayer[]) {
    if (!teamId) return;
    setRoles((prev) => {
      const copy = { ...prev };
      roster.forEach((p, i) => {
        if (i < 6) copy[p.playerId] = 'starter';
        else if (i < 8) copy[p.playerId] = 'sub';
        else delete copy[p.playerId];
      });
      return copy;
    });
    setLineupError('');
  }

  function clearTeam(teamId: number | '', roster: EditorRosterPlayer[]) {
    if (!teamId) return;
    setRoles((prev) => {
      const copy = { ...prev };
      for (const p of roster) delete copy[p.playerId];
      return copy;
    });
    setStats((prev) => {
      const copy = { ...prev };
      for (const p of roster) delete copy[p.playerId];
      return copy;
    });
    if (roster.some((p) => p.playerId === mvp)) setMvp('');
  }

  function setStat(playerId: number, key: keyof StatLine, value: string) {
    const n = Math.max(0, Math.min(20, Math.floor(Number(value) || 0)));
    setStats((prev) => ({ ...prev, [playerId]: { ...(prev[playerId] ?? { goals: 0, assists: 0, yellow: 0, red: 0 }), [key]: n } }));
  }

  function onTeamChange(side: 'home' | 'away', value: string) {
    const id = value ? Number(value) : '';
    const prevId = side === 'home' ? homeTeamId : awayTeamId;
    if (prevId) {
      const prevRoster = rosters[String(prevId)] ?? [];
      setRoles((p) => { const c = { ...p }; for (const pl of prevRoster) delete c[pl.playerId]; return c; });
      setStats((p) => { const c = { ...p }; for (const pl of prevRoster) delete c[pl.playerId]; return c; });
      if (prevRoster.some((pl) => pl.playerId === mvp)) setMvp('');
    }
    if (side === 'home') setHomeTeamId(id); else setAwayTeamId(id);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (homeTeamId && awayTeamId && homeTeamId === awayTeamId) { setError('Команды в матче должны быть разными.'); return; }
    if (errors.length > 0) { setError(errors[0]); return; }
    setBusy(true);
    const payload = {
      seasonId, modeId, tournamentId: isTournament && tournamentId !== '' ? Number(tournamentId) : null,
      homeTeamId: Number(homeTeamId), awayTeamId: Number(awayTeamId),
      homeScore: status === 'completed' ? hs : 0, awayScore: status === 'completed' ? as : 0,
      playedAt: fromLocalInput(playedAt), venue: venue.trim() || null, videoUrl: videoUrl.trim() || null, note: note.trim() || null,
      status, mvpPlayerId: status === 'completed' && mvp !== '' ? Number(mvp) : null,
      lineups: status === 'completed' ? lineups : [], events: status === 'completed' ? events : [],
    };
    const res = isEdit
      ? await apiCall(`/api/admin/matches/${matchId}`, 'PATCH', payload)
      : await apiCall('/api/admin/matches', 'POST', payload);
    setBusy(false);
    if (!res.ok) { setError(res.fields._match ? `${res.error} ${res.fields._match}` : res.error || 'Не удалось сохранить матч.'); return; }
    setSuccess(String(res.data.message ?? 'Матч сохранён. Рейтинг пересчитан.'));
    if (!isEdit && res.data.matchId) {
      router.push(`/admin/matches/${res.data.matchId}`);
      router.refresh();
    } else {
      router.refresh();
    }
  }

  async function removeMatch() {
    if (!isEdit || !window.confirm('Удалить матч? Очки будут пересчитаны, а матч можно восстановить из истории ревизий.')) return;
    setBusy(true);
    const res = await apiCall(`/api/admin/matches/${matchId}`, 'DELETE');
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    router.push('/admin/matches');
    router.refresh();
  }

  async function rollback(revisionId: number, version: number) {
    if (!isEdit) return;
    if (!window.confirm(`Откатить статистику матча к версии #${version}? Текущее состояние сохранится как новая ревизия, рейтинг пересчитается.`)) return;
    setBusy(true);
    setError('');
    const res = await apiCall(`/api/admin/matches/${matchId}/rollback`, 'POST', { revisionId });
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    setSuccess(String(res.data.message ?? 'Откат выполнен.'));
    router.refresh();
  }

  const mvpOptions = useMemo(() => {
    const opts: Array<{ playerId: number; name: string; teamName: string }> = [];
    for (const [teamId, roster] of [[homeTeamId, homeRoster], [awayTeamId, awayRoster]] as Array<[number | '', EditorRosterPlayer[]]>) {
      const team = teams.find((t) => t.id === teamId);
      for (const p of roster) {
        const role = roles[p.playerId];
        if (role === 'starter' || role === 'sub') opts.push({ playerId: p.playerId, name: p.name, teamName: team?.name ?? '' });
      }
    }
    return opts;
  }, [homeTeamId, awayTeamId, homeRoster, awayRoster, roles, teams]);

  const scored = status === 'completed';

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-head">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Link href="/admin/matches" className="link-arrow" style={{ fontSize: '0.78rem' }}><ArrowLeft size={14} aria-hidden="true" /> К списку матчей</Link>
          </div>
          <h1 className="admin-title">{isEdit ? `Матч #${matchId}` : 'Новый матч'}</h1>
          <div className="admin-sub">Создание и редактирование статистики. После сохранения очки игроков и команд пересчитываются автоматически.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isEdit && <button type="button" className="btn btn-danger btn-sm" onClick={removeMatch} disabled={busy}><Trash2 size={15} aria-hidden="true" /> Удалить матч</button>}
          <button type="submit" className="btn btn-primary" disabled={busy || errors.length > 0} title={errors[0] ?? undefined}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} {isEdit ? 'Сохранить и пересчитать' : 'Создать матч и начислить очки'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert--error mb-3" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{error}</span></div>}
      {success && <div className="alert alert--success mb-3" role="status"><CheckCircle2 size={18} aria-hidden="true" /><span>{success}</span></div>}
      {lineupError && <div className="alert alert--warn mb-3" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{lineupError}</span></div>}

      <div className="admin-card">
        <div className="admin-card__title">Параметры матча</div>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
          <div className="field">
            <label className="label" htmlFor="me-season">Сезон <span className="req">*</span></label>
            <select id="me-season" className="select" value={seasonId} onChange={(e) => { setSeasonId(Number(e.target.value)); setTournamentId(''); }}>
              {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}{s.status === 'archived' ? ' (архив)' : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="me-mode">Режим <span className="req">*</span></label>
            <select id="me-mode" className="select" value={modeId} onChange={(e) => { setModeId(Number(e.target.value)); setTournamentId(''); }}>
              {modes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          {isTournament && (
            <div className="field">
              <label className="label" htmlFor="me-tournament">Турнир <span className="req">*</span></label>
              <select id="me-tournament" className="select" value={tournamentId} onChange={(e) => setTournamentId(e.target.value ? Number(e.target.value) : '')}>
                <option value="">— выберите турнир —</option>
                {seasonTournaments.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.month})</option>)}
              </select>
              {seasonTournaments.length === 0 && <span className="hint">В этом сезоне ещё нет турниров — создайте в разделе «Режимы и турниры».</span>}
            </div>
          )}
          <div className="field">
            <label className="label" htmlFor="me-status">Статус</label>
            <select id="me-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="completed">Завершён (статистика и очки)</option>
              <option value="scheduled">Запланирован (без статистики)</option>
              <option value="cancelled">Отменён</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="me-date">Дата и время (МСК) <span className="req">*</span></label>
            <input id="me-date" className="input" type="datetime-local" value={playedAt} onChange={(e) => setPlayedAt(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="me-venue">Место проведения</label>
            <input id="me-venue" className="input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Арена 6×6" maxLength={120} />
          </div>
          <div className="field">
            <label className="label" htmlFor="me-video">Ссылка на видео / трансляцию</label>
            <input id="me-video" className="input" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://…" maxLength={500} />
          </div>
          <div className="field">
            <label className="label" htmlFor="me-home">Хозяева <span className="req">*</span></label>
            <select id="me-home" className="select" value={homeTeamId} onChange={(e) => onTeamChange('home', e.target.value)} required>
              <option value="">— выберите команду —</option>
              {activeTeams.filter((t) => t.id !== awayTeamId).map((t) => <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="me-away">Гости <span className="req">*</span></label>
            <select id="me-away" className="select" value={awayTeamId} onChange={(e) => onTeamChange('away', e.target.value)} required>
              <option value="">— выберите команду —</option>
              {activeTeams.filter((t) => t.id !== homeTeamId).map((t) => <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ''}</option>)}
            </select>
          </div>
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <label className="label" htmlFor="me-note">Примечание</label>
          <input id="me-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Например: «Кубок: полуфинал» или «Матч перенесён»" maxLength={500} />
        </div>
      </div>

      {scored && (
        <>
          <div className="admin-card">
            <div className="admin-card__title"><Star size={17} aria-hidden="true" style={{ color: 'var(--amber-400)' }} /> Счёт, заявки и события</div>
            {!homeTeamId || !awayTeamId ? (
              <div className="empty-state"><b>Сначала выберите команды</b><span>После выбора команд появятся их составы для заявки на матч и ввода голов, ассистов и карточек.</span></div>
            ) : (
              <>
                <div className="grid grid-2" style={{ gap: 14 }}>
                  <div className="lineup-team">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <strong style={{ color: 'var(--silver-50)', fontSize: '1.05rem' }}>{homeTeam?.name ?? 'Хозяева'}</strong>
                      <span className="tag tag--blue">Основа {homeRoleCounts.starter}/6 · Запас {homeRoleCounts.sub}/2</span>
                    </div>
                    <div className="flex flex-wrap items-end gap-2 mb-1">
                      <div className="field" style={{ width: 110 }}>
                        <label className="label" htmlFor="me-hs">Голы хозяев</label>
                        <input id="me-hs" className="input" type="number" min={0} max={99} value={homeScore} onChange={(e) => setHomeScore(e.target.value)} />
                      </div>
                      <div className="small" style={{ paddingBottom: 10 }}>
                        В событиях: <strong style={{ color: homeGoals === hs ? 'var(--green-400)' : 'var(--amber-400)' }}>{homeGoals}</strong> / {hs} · ассисты {homeAssists}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2" style={{ margin: '8px 0' }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => autoLineup(homeTeamId, homeRoster)}><Wand2 size={14} aria-hidden="true" /> Автосостав 6+2</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearTeam(homeTeamId, homeRoster)}>Очистить</button>
                    </div>
                    <RosterEditor roster={homeRoster} roles={roles} stats={stats} setRole={(pid, next) => setRole(homeTeamId, homeRoster, pid, next)} setStat={setStat} />
                  </div>

                  <div className="lineup-team">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <strong style={{ color: 'var(--silver-50)', fontSize: '1.05rem' }}>{awayTeam?.name ?? 'Гости'}</strong>
                      <span className="tag tag--blue">Основа {awayRoleCounts.starter}/6 · Запас {awayRoleCounts.sub}/2</span>
                    </div>
                    <div className="flex flex-wrap items-end gap-2 mb-1">
                      <div className="field" style={{ width: 110 }}>
                        <label className="label" htmlFor="me-as">Голы гостей</label>
                        <input id="me-as" className="input" type="number" min={0} max={99} value={awayScore} onChange={(e) => setAwayScore(e.target.value)} />
                      </div>
                      <div className="small" style={{ paddingBottom: 10 }}>
                        В событиях: <strong style={{ color: awayGoals === as ? 'var(--green-400)' : 'var(--amber-400)' }}>{awayGoals}</strong> / {as} · ассисты {awayAssists}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2" style={{ margin: '8px 0' }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => autoLineup(awayTeamId, awayRoster)}><Wand2 size={14} aria-hidden="true" /> Автосостав 6+2</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearTeam(awayTeamId, awayRoster)}>Очистить</button>
                    </div>
                    <RosterEditor roster={awayRoster} roles={roles} stats={stats} setRole={(pid, next) => setRole(awayTeamId, awayRoster, pid, next)} setStat={setStat} />
                  </div>
                </div>

                <div className="form-grid" style={{ marginTop: 14 }}>
                  <div className="field">
                    <label className="label" htmlFor="me-mvp">MVP матча <span className="req">*</span></label>
                    <select id="me-mvp" className="select" value={mvp} onChange={(e) => setMvp(e.target.value ? Number(e.target.value) : '')}>
                      <option value="">— выберите лучшего игрока —</option>
                      {mvpOptions.map((o) => <option key={o.playerId} value={o.playerId}>{o.name} · {o.teamName}</option>)}
                    </select>
                    <span className="hint">MVP выбирается только из заявки на матч. Получает +3 очка (коэффициент настраивается в «Досье»).</span>
                  </div>
                  <div className="field">
                    <label className="label">Проверка перед сохранением</label>
                    {errors.length === 0 ? (
                      <div className="alert alert--success" style={{ padding: '0.55rem 0.75rem' }}><CheckCircle2 size={16} aria-hidden="true" /><span>Данные корректны: составы, счёт и события согласованы.</span></div>
                    ) : (
                      <div className="alert alert--warn" style={{ padding: '0.55rem 0.75rem', display: 'block' }}>
                        <strong style={{ display: 'block', marginBottom: 4 }}>Нужно исправить:</strong>
                        <ul style={{ paddingLeft: '1.1em', fontSize: '0.84rem' }}>{errors.map((er) => <li key={er}>{er}</li>)}</ul>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {pointsSummary && (
            <div className="admin-card">
              <div className="admin-card__title">Начислено этим матчем</div>
              <div className="grid grid-2">
                <div>
                  <div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)' }}>{homeTeam?.name ?? 'Хозяева'}: <span className="text-blue">{formatSigned(pointsSummary.home)} очк.</span></div>
                  <BreakdownChips b={pointsSummary.homeBreakdown} labels={pointsLabels} />
                </div>
                <div>
                  <div className="small" style={{ fontWeight: 600, color: 'var(--silver-50)' }}>{awayTeam?.name ?? 'Гости'}: <span className="text-blue">{formatSigned(pointsSummary.away)} очк.</span></div>
                  <BreakdownChips b={pointsSummary.awayBreakdown} labels={pointsLabels} />
                </div>
              </div>
              <p className="hint" style={{ marginTop: 8 }}>Итоговые очки игроков и команд смотрите на <Link href={isEdit ? `/matches/${matchId}` : '/top'} style={{ textDecoration: 'underline' }}>странице матча</Link> и в топах.</p>
            </div>
          )}
        </>
      )}

      {!scored && (
        <div className="alert alert--info mb-3" style={{ marginTop: 12 }}>
          <AlertCircle size={18} aria-hidden="true" />
          <span>{status === 'scheduled' ? 'Матч будет добавлен в расписание без статистики и очков. Составы и события можно внести позже, когда матч состоится.' : 'Отменённый матч не влияет на рейтинг и не показывается в расписании.'}</span>
        </div>
      )}

      {isEdit && revisions.length > 0 && (
        <div className="admin-card" style={{ marginTop: 16 }}>
          <div className="admin-card__title"><History size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> История изменений и откат</div>
          <p className="small muted" style={{ marginBottom: 8 }}>Каждое сохранение создаёт ревизию. Откат восстанавливает статистику выбранной версии и автоматически пересчитывает рейтинг (действие фиксируется в журнале аудита).</p>
          {revisions.map((r, idx) => (
            <div key={r.id} className="revision-row">
              <span>
                <strong style={{ color: 'var(--silver-50)' }}>v{r.version}</strong> · {REVISION_ACTION[r.action] ?? r.action} · {formatDateTime(r.createdAt)}
                {r.createdByName && <> · {r.createdByName}</>}
                {idx === 0 && <span className="tag tag--green" style={{ marginLeft: 8, fontSize: '0.62rem' }}>текущая</span>}
              </span>
              {idx > 0 && (
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => rollback(r.id, r.version)}>
                  <RotateCcw size={14} aria-hidden="true" /> Откатить к v{r.version}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </form>
  );
}

function countRoles(roster: EditorRosterPlayer[], roles: Record<number, LineupRole>): { starter: number; sub: number } {
  let starter = 0;
  let sub = 0;
  for (const p of roster) {
    if (roles[p.playerId] === 'starter') starter++;
    else if (roles[p.playerId] === 'sub') sub++;
  }
  return { starter, sub };
}

function sumStat(roster: EditorRosterPlayer[], roles: Record<number, LineupRole>, stats: Record<number, StatLine>, key: keyof StatLine): number {
  let total = 0;
  for (const p of roster) {
    if (roles[p.playerId] === 'starter' || roles[p.playerId] === 'sub') total += stats[p.playerId]?.[key] ?? 0;
  }
  return total;
}

function RosterEditor({ roster, roles, stats, setRole, setStat }: {
  roster: EditorRosterPlayer[];
  roles: Record<number, LineupRole>;
  stats: Record<number, StatLine>;
  setRole: (playerId: number, next: LineupRole) => void;
  setStat: (playerId: number, key: keyof StatLine, value: string) => void;
}) {
  if (roster.length === 0) {
    return <p className="small muted">В команде нет игроков. Добавьте состав в личном кабинете капитана или в разделе «Команды».</p>;
  }
  return (
    <div>
      {roster.map((p) => {
        const role = roles[p.playerId] ?? 'out';
        const st = stats[p.playerId] ?? { goals: 0, assists: 0, yellow: 0, red: 0 };
        return (
          <div key={p.playerId} className="lineup-player">
            <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
              <Avatar name={p.name} src={p.avatarUrl} size="xs" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: role === 'out' ? 'var(--silver-400)' : 'var(--silver-50)', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {p.number != null ? `#${p.number} ` : ''}{p.name}
                </div>
                <div className="tiny dim">{POSITION_SHORT[p.position] ?? p.position}</div>
              </div>
            </div>
            <div className="lineup-player__btns" role="group" aria-label={`Роль в заявке: ${p.name}`}>
              <button type="button" className={cn('seg-btn', role === 'starter' && 'seg-btn--on', role === 'out' && 'seg-btn--off')} onClick={() => setRole(p.playerId, role === 'starter' ? 'out' : 'starter')} aria-pressed={role === 'starter'} title={role === 'starter' ? 'В основе — нажмите, чтобы исключить из заявки' : 'Поставить в основу'}>Основа</button>
              <button type="button" className={cn('seg-btn', role === 'sub' && 'seg-btn--on-sub', role === 'out' && 'seg-btn--off')} onClick={() => setRole(p.playerId, role === 'sub' ? 'out' : 'sub')} aria-pressed={role === 'sub'} title={role === 'sub' ? 'В запасе — нажмите, чтобы исключить из заявки' : 'Поставить в запас'}>Запас</button>
            </div>
            {(role === 'starter' || role === 'sub') && (
              <div className="lineup-player__stats">
                {STAT_KEYS.map((k) => (
                  <label key={k.key} className="stat-input">
                    {k.label}
                    <input type="number" min={0} max={20} value={st[k.key]} onChange={(e) => setStat(p.playerId, k.key, e.target.value)} aria-label={`${k.label}: ${p.name}`} />
                  </label>
                ))}
                <span className="tiny dim">Очки рассчитаются автоматически</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function BreakdownChips({ b, labels }: { b: Record<string, number>; labels: Record<string, string> }) {
  const entries = Object.entries(b).filter(([, v]) => v !== 0);
  if (entries.length === 0) return <span className="tiny dim">—</span>;
  return (
    <div className="flex flex-wrap gap-1" style={{ marginTop: 4 }}>
      {entries.map(([k, v]) => (
        <span key={k} className="tag" style={{ fontSize: '0.66rem', padding: '0.14rem 0.42rem', whiteSpace: 'normal' }}>{labels[k] ?? k}: <strong>{formatSigned(v)}</strong></span>
      ))}
    </div>
  );
}
