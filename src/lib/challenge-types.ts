/** Клиент-безопасные типы и подписи для вызовов команд и командной почты. */

export const CHALLENGE_STATUSES = ['pending', 'accepted', 'declined', 'cancelled'] as const;
export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

export const CHALLENGE_STATUS_LABELS: Record<ChallengeStatus, string> = {
  pending: 'Ожидает ответа',
  accepted: 'Принят',
  declined: 'Отклонён',
  cancelled: 'Отменён',
};

export const CHALLENGE_STATUS_TAGS: Record<ChallengeStatus, string> = {
  pending: 'tag--amber',
  accepted: 'tag--green',
  declined: 'tag--burgundy',
  cancelled: 'tag--dim',
};

export const CHALLENGE_MODE_SLUGS = ['game', 'rating'] as const;
export type ChallengeModeSlug = (typeof CHALLENGE_MODE_SLUGS)[number];

export interface ChallengeTeamOption {
  id: number;
  name: string;
  city: string | null;
  logoUrl: string | null;
  rosterCount: number;
}

export interface TeamChallengeView {
  id: number;
  seasonId: number;
  modeId: number;
  modeSlug: string;
  modeName: string;
  fromTeamId: number;
  fromTeamName: string;
  fromTeamLogo: string | null;
  toTeamId: number;
  toTeamName: string;
  toTeamLogo: string | null;
  message: string | null;
  status: ChallengeStatus;
  responseNote: string | null;
  respondedAt: string | null;
  respondedByName: string | null;
  createdAt: string;
  /** Для входящего вызова: может ли текущий зритель (капитан принимающей команды) ответить */
  canRespond?: boolean;
  /** Для исходящего вызова: может ли текущий зритель отменить его */
  canCancel?: boolean;
}

export interface TeamMailItem {
  id: number;
  kind: 'challenge' | 'challenge_accepted' | 'challenge_declined' | 'challenge_cancelled' | 'info';
  title: string;
  body: string;
  createdAt: string;
  challenge: TeamChallengeView | null;
}
