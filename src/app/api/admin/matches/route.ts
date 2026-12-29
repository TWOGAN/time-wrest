import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { saveMatch, type MatchInput } from '@/lib/matches';
import { getMatchPoints } from '@/lib/ratings';
import { matchSchema } from '@/lib/schemas';

export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'matches.manage');
  const body = await parseBody(req, matchSchema);
  const input: MatchInput = {
    seasonId: body.seasonId, modeId: body.modeId, tournamentId: body.tournamentId ?? null,
    homeTeamId: body.homeTeamId, awayTeamId: body.awayTeamId, homeScore: body.homeScore, awayScore: body.awayScore,
    playedAt: new Date(body.playedAt).toISOString(), venue: body.venue ?? null, videoUrl: body.videoUrl ?? null,
    note: body.note ?? null, status: body.status, mvpPlayerId: body.mvpPlayerId ?? null,
    lineups: body.lineups, events: body.events,
  };
  const res = saveMatch(input, { adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });
  return ok({ ...res, points: getMatchPoints(res.matchId), message: `Матч #${res.matchId} сохранён. Рейтинг пересчитан.` });
});
