import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { deleteMatch, getMatchSnapshot, saveMatch, type MatchInput } from '@/lib/matches';
import { getMatchPoints } from '@/lib/ratings';
import { matchSchema } from '@/lib/schemas';
import { notFound } from '@/lib/errors';

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'matches.manage');
  const matchId = Number(params.id);
  if (!getMatchSnapshot(matchId)) throw notFound('Матч не найден.');
  const body = await parseBody(req, matchSchema);
  const input: MatchInput = {
    seasonId: body.seasonId, modeId: body.modeId, tournamentId: body.tournamentId ?? null,
    homeTeamId: body.homeTeamId, awayTeamId: body.awayTeamId, homeScore: body.homeScore, awayScore: body.awayScore,
    playedAt: new Date(body.playedAt).toISOString(), venue: body.venue ?? null, videoUrl: body.videoUrl ?? null,
    note: body.note ?? null, status: body.status, mvpPlayerId: body.mvpPlayerId ?? null,
    lineups: body.lineups, events: body.events,
  };
  const res = saveMatch(input, { matchId, adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });
  return ok({ ...res, points: getMatchPoints(matchId), message: `Статистика матча #${matchId} обновлена. Рейтинг пересчитан.` });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'matches.manage');
  const matchId = Number(params.id);
  const res = deleteMatch(matchId, { adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });
  return ok({ ...res, message: `Матч #${matchId} удалён. Очки пересчитаны. Восстановить можно из истории ревизий.` });
});
