import { buildPlayerCardModel, type PlayerCardStats } from '@/lib/player-card';
import { cn } from '@/lib/format';

export interface PlayerCardProps {
  name: string;
  position: string;
  number: number | null;
  avatarUrl: string | null;
  teamName: string | null;
  teamLogoUrl?: string | null;
  isCaptain?: boolean;
  stats: PlayerCardStats;
  /** Подпись сезона в подвале карточки, например «Сезон 2 · Зима 2026/27» */
  seasonLabel: string;
  className?: string;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

/**
 * Карточка игрока в стиле футбольных симуляторов: OVR, позиция, портрет,
 * имя, клуб и шесть ключевых показателей сезона. Четыре серии:
 * TOTW (тёмно-оранжевая), золотая, серебряная и бронзовая.
 */
export function PlayerCard({
  name, position, number, avatarUrl, teamName, teamLogoUrl, isCaptain, stats, seasonLabel, className,
}: PlayerCardProps) {
  const model = buildPlayerCardModel(stats);
  const initials = initialsOf(name);
  const numeral = number != null ? String(number) : initials.slice(0, 1);

  return (
    <article
      className={cn('pl-card', className)}
      data-tier={model.tier}
      data-testid="player-card"
      aria-label={`Карточка игрока ${name}: рейтинг ${model.overall}, позиция ${model.positionCode}`}
    >
      <div className="pl-card__bg" aria-hidden="true" />
      <div className="pl-card__frame" aria-hidden="true" />

      <header className="pl-card__top">
        <div className="pl-card__rating">
          <b>{model.overall}</b>
          <span>OVR</span>
          <em>{model.positionCode}</em>
        </div>
        <div className="pl-card__club" title={teamName ?? 'Свободный агент'}>
          {teamLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={teamLogoUrl} alt="" width={48} height={52} />
          ) : (
            <span className="pl-card__club-empty">TW</span>
          )}
        </div>
      </header>

      <div className="pl-card__portrait" aria-hidden="true">
        <span className="pl-card__numeral">{numeral}</span>
        <div className="pl-card__avatar">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="" />
          ) : (
            <span>{initials}</span>
          )}
        </div>
      </div>

      <div className="pl-card__plate">
        <div className="pl-card__name" title={name}>{name}</div>
        <div className="pl-card__sub">
          {isCaptain && <span className="pl-card__captain" title="Капитан команды">К</span>}
          <span className="pl-card__team">{teamName ?? 'Свободный агент'}</span>
          {number != null && (
            <>
              <i aria-hidden="true">·</i>
              <span>#{number}</span>
            </>
          )}
        </div>
      </div>

      <dl className="pl-card__stats">
        {model.stats.map((s) => (
          <div key={s.key} className="pl-card__stat">
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>

      <footer className="pl-card__foot">
        <span className="pl-card__tier" title={model.tierTitle}>{model.tierLabel}</span>
        <span className="pl-card__season">{seasonLabel}</span>
      </footer>
    </article>
  );
}
