import { guardAdminPage } from '@/lib/admin-guard';
import { listStaff } from '@/lib/users';
import { StaffAdmin, type AdminStaffRow } from '@/components/admin/StaffAdmin';

export const metadata = { title: 'Сотрудники' };

export default async function AdminStaffPage() {
  const admin = await guardAdminPage('staff.manage');
  const rows: AdminStaffRow[] = listStaff().map((u) => ({
    id: u.id, displayName: u.displayName, email: u.email, login: u.login, adminLevel: u.adminLevel,
    createdAt: u.createdAt, codeActive: u.codeActive, codeCreatedAt: u.codeCreatedAt, codeUsedAt: u.codeUsedAt, isBlocked: u.isBlocked,
  }));
  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Команда лиги</div>
          <h1 className="admin-title">Сотрудники</h1>
          <div className="admin-sub">Администраторы и модераторы не регистрируются самостоятельно: их создаёт администратор, а система генерирует одноразовый код входа.</div>
        </div>
      </div>
      <StaffAdmin rows={rows} selfId={admin.id} actorIsSuperadmin={admin.adminLevel === 'superadmin'} />
    </>
  );
}
