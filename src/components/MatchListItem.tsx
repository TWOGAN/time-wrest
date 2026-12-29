import Link from 'next/link';
import { formatDateTimeShort } from '@/lib/format';

export interface MatchListData {
  id: number;
  playedAt: string;
  status: string;
  homeScore: number;
  awayScore: number;
  modeName: string;
  home: { id: number; name: string; logoUrl: string | null };
  away: { id: number; name: string; logoUrl: string | null };
}

export function MatchListItem({ match, showMeta = true }: { match: MatchListData; showMeta?: boolean }) {
  const scheduled = match.status === 'scheduled';
  return (
    <Link href={`/matches/${match.id}`} className="match-row" style={{ display: 'block', padding: 0, borderBottom: 0 }}>
      {showMeta && (
        <div className="flex items-center justify-between gap-2" style={{ padding: '0.55rem 0 0.1rem', fontSize: '0.72rem', color: 'var(--text-dim)' }}>
          <span>{formatDateTimeShort(match.playedAt)}</span>
          <span className="tag" style={{ fontSize: '0.62rem', padding: '0.12rem 0.45rem' }}>{match.modeName}</span>
        </div>
      )}
      <div className="match-row" style={{ borderBottom: showMeta ? 0 : undefined, paddingTop: showMeta ? 0.35 : 0.6 }}>
        <span className="match-row__side">
          {match.home.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={match.home.logoUrl} alt="" width={24} height={26} loading="lazy" />
          )}
          <span>{match.home.name}</span>
        </span>
        <span className={`match-row__score${scheduled ? ' match-row__score--upcoming' : ''}`}>
          {scheduled ? 'СКОРО' : `${match.homeScore} : ${match.awayScore}`}
        </span>
        <span className="match-row__side match-row__side--away">
          <span>{match.away.name}</span>
          {match.away.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={match.away.logoUrl} alt="" width={24} height={26} loading="lazy" />
          )}
        </span>
      </div>
    </Link>
  );
}
