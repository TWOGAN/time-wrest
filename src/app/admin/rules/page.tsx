import { guardAdminPage } from '@/lib/admin-guard';
import { hasPermission } from '@/lib/permissions';
import { getRuleDefinitions, getSettings, SETTING_DEFINITIONS } from '@/lib/settings';
import { getCurrentSeason } from '@/lib/season';
import { RulesAdmin } from '@/components/admin/RulesAdmin';

export const metadata = { title: 'Досье и правила' };

export default async function AdminRulesPage() {
  const admin = await guardAdminPage('audit.view');
  const season = getCurrentSeason();
  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Настройки начисления очков</div>
          <h1 className="admin-title">Досье и правила</h1>
          <div className="admin-sub">Таблица коэффициентов, по которой автоматически считаются очки игроков и команд. Значения хранятся в БД и меняются без правки кода; при сохранении рейтинг пересчитывается транзакционно.</div>
        </div>
      </div>
      <RulesAdmin
        rules={getRuleDefinitions()}
        settings={getSettings()}
        settingDefs={SETTING_DEFINITIONS}
        canEdit={hasPermission(admin, 'rules.manage')}
        seasonName={season?.name ?? '—'}
      />
    </>
  );
}
