import { AlertCircle, CheckCircle2, HeartHandshake } from 'lucide-react';
import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { listSponsors, getSponsorshipLimits } from '@/lib/sponsors';
import { SponsorsAdmin, type AdminApplication } from '@/components/admin/SponsorsAdmin';
import { vkConfigured, vkNotifyPeerId, vkTargetLabel } from '@/lib/vk';
import { cn, formatDateTimeShort, formatMoney } from '@/lib/format';

export const metadata = { title: 'Спонсоры и заявки' };

const DONATION_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Ожидает оплаты', cls: 'tag--amber' },
  paid: { label: 'Оплачен', cls: 'tag--green' },
  failed: { label: 'Ошибка', cls: 'tag--burgundy' },
  refunded: { label: 'Возврат', cls: 'tag--dim' },
};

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

  const donations = all<{
    id: number; public_id: string; donor_name: string | null; donor_email: string; is_anonymous: number; amount: number;
    status: string; provider: string; message: string | null; target_type: string | null; target_team_id: number | null;
    target_player_id: number | null; created_at: string;
  }>(
    `SELECT id, public_id, donor_name, donor_email, is_anonymous, amount, status, provider, message, target_type,
            target_team_id, target_player_id, created_at
     FROM donations ORDER BY created_at DESC, id DESC LIMIT 50`,
  ).map((d) => ({ ...d, targetLabel: vkTargetLabel(d.target_type, d.target_team_id, d.target_player_id) }));

  const vkOn = vkConfigured();

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Партнёры лиги</div>
          <h1 className="admin-title">Спонсоры и заявки</h1>
          <div className="admin-sub">Обработка заявок на спонсорство (новая → в переговорах → активна → завершена), загрузка логотипов и управление сроками. По окончании срока логотип скрывается автоматически.</div>
        </div>
      </div>

      {vkOn ? (
        <div className="alert alert--success mb-3" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>VK-уведомления включены: новые заявки в лигу, запросы на донат и анкеты спонсоров приходят в личные сообщения ВК (контакт: {vkNotifyPeerId()}). Получатель меняется в «Досье и правила» → «VK для уведомлений».</span>
        </div>
      ) : (
        <div className="alert alert--warn mb-3" role="status">
          <AlertCircle size={18} aria-hidden="true" />
          <span>
            VK-уведомления выключены: добавьте <code>VK_TOKEN</code> сообщества в <code>.env.local</code> и перезапустите сервер (проверка — <code>npm run vk:test</code>).
            Новые запросы пока пишутся только в <code>data/vk-notifications.log</code> и видны в таблице «Донаты» ниже.
          </span>
        </div>
      )}

      <SponsorsAdmin applications={applications} sponsors={sponsors} teams={teams} players={players} limits={getSponsorshipLimits()} />

      <div className="admin-card mt-3" id="donations">
        <div className="admin-card__title">
          <HeartHandshake size={17} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Донаты <span className="tag tag--silver">{donations.length}</span>
        </div>
        {donations.length === 0 ? (
          <p className="small muted">Запросов на донат пока нет.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr><th>Дата</th><th>Донатер</th><th className="num">Сумма</th><th>Назначение</th><th>Статус</th><th>Сообщение</th></tr>
              </thead>
              <tbody>
                {donations.map((d) => {
                  const st = DONATION_STATUS[d.status] ?? { label: d.status, cls: 'tag--dim' };
                  return (
                    <tr key={d.id}>
                      <td className="nowrap">
                        <span className="small">{formatDateTimeShort(d.created_at)}</span>
                        <span className="tiny dim" style={{ display: 'block' }}>{d.public_id}</span>
                      </td>
                      <td>
                        <span className="small">{d.is_anonymous ? 'Анонимно на сайте' : (d.donor_name || 'Без имени')}</span>
                        <span className="tiny dim" style={{ display: 'block' }}>{d.donor_email}</span>
                      </td>
                      <td className="num strong">{formatMoney(d.amount)}</td>
                      <td className="small">{d.targetLabel}</td>
                      <td><span className={cn('tag', st.cls)}>{st.label}</span></td>
                      <td className="small" style={{ maxWidth: 200, whiteSpace: 'normal', wordBreak: 'break-word' }}>{d.message || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint" style={{ marginTop: 10 }}>Показаны последние 50 записей. Статус «Ожидает оплаты» — человек заполнил анкету, но ещё не оплатил (в демо-режиме оплата имитируется на странице оплаты).</p>
      </div>
    </>
  );
}
