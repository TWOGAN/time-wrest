/** Типы данных личного кабинета (клиент-безопасные, без импортов серверных модулей). */
import type { TeamMailItem } from './challenge-types';

export interface AccountPlayer {
  id: number;
  name: string;
  position: string;
  number: number | null;
  bio: string | null;
  avatarUrl: string | null;
}

export interface AccountTeam {
  id: number;
  name: string;
  city: string | null;
  description: string | null;
  logoUrl: string | null;
  isCaptain: boolean;
  rosterCount: number;
  points: number;
  rank: number | null;
}

export interface RosterMember {
  playerId: number;
  name: string;
  position: string;
  number: number | null;
  avatarUrl: string | null;
  rosterRole: 'starter' | 'sub';
  isCaptain: boolean;
  points: number;
  goals: number;
  assists: number;
  matches: number;
  joinedAt: string;
}

export interface PendingRequest {
  id: number;
  playerId: number;
  name: string;
  position: string;
  number: number | null;
  avatarUrl: string | null;
  message: string | null;
  createdAt: string;
}

export interface PendingInvite {
  id: number;
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  city: string | null;
  createdAt: string;
}

export interface MyRequest {
  id: number;
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  status: string;
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface TeamOption {
  id: number;
  name: string;
  city: string | null;
  logoUrl: string | null;
  rosterCount: number;
  captainName: string | null;
  description: string | null;
}

export interface AccountData {
  user: {
    id: number;
    displayName: string;
    email: string;
    login: string | null;
    role: 'guest' | 'player' | 'admin';
    adminLevel: string | null;
    adminLevelLabel: string | null;
    avatarUrl: string | null;
    birthDate: string | null;
    parentalConsent: boolean;
    createdAt: string;
    isStaff: boolean;
    canManageStaff: boolean;
  };
  player: AccountPlayer | null;
  team: AccountTeam | null;
  roster: RosterMember[];
  pendingRequests: PendingRequest[];
  myInvites: PendingInvite[];
  myRequests: MyRequest[];
  teams: TeamOption[];
  rating: { points: number; rank: number | null; totalPlayers: number; matches: number; goals: number; assists: number; mvp: number; cleanSheets: number; trophies: number } | null;
  trophies: Array<{ id: number; title: string; kind: string; awardedAt: string }>;
  sponsors: Array<{ id: number; name: string; kind: string; entityType: string; entityName: string | null; logoUrl: string | null; endsAt: string }>;
  staff: { codeActive: boolean; codeCreatedAt: string | null; codeUsedAt: string | null } | null;
  seasonName: string;
  /** Командная почта: один общий ящик на всех игроков команды */
  teamMail: TeamMailItem[];
  teamMailUnread: number;
}
