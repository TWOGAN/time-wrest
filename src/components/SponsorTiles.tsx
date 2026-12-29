import Link from 'next/link';
import type { SponsorRow } from '@/lib/sponsors';

export function SponsorTiles({ sponsors }: { sponsors: SponsorRow[] }) {
  return (
    <div className="sponsor-strip">
      {sponsors.map((s) => {
        const href = s.entityType === 'team' && s.teamId ? `/teams/${s.teamId}` : s.entityType === 'player' && s.playerId ? `/players/${s.playerId}` : null;
        const body = (
          <>
            {s.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.logoUrl} alt={`Логотип спонсора: ${s.name}`} loading="lazy" />
            ) : (
              <span className="display" style={{ fontSize: '1.3rem', color: 'var(--silver-100)', lineHeight: 1.1 }}>{s.name}</span>
            )}
            <span className="sponsor-tile__meta">
              <span className="sponsor-tile__name">{s.name}</span>
              <span className="sponsor-tile__sub">
                {s.kind === 'person' ? 'Частный спонсор' : 'Компания-спонсор'}
                {s.entityName ? ` · ${s.entityType === 'team' ? 'команда' : 'игрок'} «${s.entityName}»` : ''}
              </span>
            </span>
          </>
        );
        return href ? (
          <Link key={s.id} href={href} className="sponsor-tile">{body}</Link>
        ) : (
          <div key={s.id} className="sponsor-tile">{body}</div>
        );
      })}
    </div>
  );
}
