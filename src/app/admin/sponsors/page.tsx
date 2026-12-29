import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { listSponsors, getSponsorshipLimits } from '@/lib/sponsors';
import { SponsorsAdmin, type AdminApplication } from '@/components/admin/SponsorsAdmin';

export const metadata = { title: 'Спонсоры и заявки' };

export default async function AdminSponsorsPage() {
  await guardAdminPage('sponsors.manage');
  const applications: AdminApplication[] = all<{
    id: number; applicant_name: string; company: string | null; contact_email: string; contact_phone: string | null;
    target_type: string; target_team_id: number | null; target_player_id: number | null; amount: number; duration_months: number;
    message: string | null; status: string; admin_notes: string | null; created_at: string; target_name: string | null;
  }>(
    `SELECT a.id, a.applicant_name, a.company, a.contact_email, a.contact_phone, a.target_type, a.target_team_id, a.target_player_id,
            a.amount, a.duration_months, a.message, a.status, a.admin_notes, a.created_at,
            COALESCE(t.name, p.display_name) AS target_name
     FROM sponsorship_applications a
     LEFT JOIN teams t ON t.id = a.target_team_id
     LEFT JOIN players p ON p.id = a.target_player_id
     ORDER BY CASE a.status WHEN 'new' THEN 0 WHEN 'negotiating' THEN 1 WHEN 'active' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END, a.created_at DESC`,
  ).map((a) => ({
    id: a.id, applicantName: a.applicant_name, company: a.company, contactEmail: a.contact_email, contactPhone: a.contact_phone,
    targetType: a.target_type as 'team' | 'player', targetTeamId: a.target_team_id, targetPlayerId: a.target_player_id, targetName: a.target_name,
    amount: a.amount, durationMonths: a.duration_months, message: a.message, status: a.status, adminNotes: a.admin_notes, createdAt: a.created_at,
  }));

  const sponsors = listSponsors().map((s) => ({
    id: s.id, name: s.name, kind: s.kind, entityType: s.entityType, teamId: s.teamId, playerId: s.playerId, entityName: s.entityName,
    logoUrl: s.logoUrl, amount: s.amount, startsAt: s.startsAt, endsAt: s.endsAt, status: s.status, notes: s.notes, isActiveNow: s.isActiveNow,
  }));

  const teams = all<{ id: number; name: string }>("SELECT id, name FROM teams WHERE status = 'active' ORDER BY name")
    .map((t) => ({ id: t.id, name: t.name }));
  const players = all<{ id: number; display_name: string; team_name: string | null }>(
    `SELECT p.id, p.display_name, t.name AS team_name FROM players p
     LEFT JOIN team_members tm ON tm.player_id = p.id AND tm.left_at IS NULL LEFT JOIN teams t ON t.id = tm.team_id
     WHERE p.user_id IS NOT NULL ORDER BY p.display_name`,
  ).map((p) => ({ id: p.id, name: p.display_name, teamName: p.team_name }));

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Партнёры лиги</div>
          <h1 className="admin-title">Спонсоры и заявки</h1>
          <div className="admin-sub">Обработка заявок на спонсорство (новая → в переговорах → активна → завершена), загрузка логотипов и управление сроками. По окончании срока логотип скрывается автоматически.</div>
        </div>
      </div>
      <SponsorsAdmin applications={applications} sponsors={sponsors} teams={teams} players={players} limits={getSponsorshipLimits()} />
    </>
  );
}
