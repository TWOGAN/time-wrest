import Link from 'next/link';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { guardAdminPage } from '@/lib/admin-guard';
import { firstParam, type SearchParams } from '@/lib/api';
import { countLeagueApplications, listLeagueApplications } from '@/lib/league-applications';
import { isLeagueApplicationStatus } from '@/lib/league-applications-shared';
import { vkConfigured, vkNotifyPeerId } from '@/lib/vk';
import { LeagueApplicationsAdmin } from '@/components/admin/LeagueApplicationsAdmin';

export const metadata = { title: 'Заявки в лигу' };

export default async function AdminApplicationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await guardAdminPage('applications.manage');
  const sp = await searchParams;
  const rawStatus = firstParam(sp.status, '');
  const status = isLeagueApplicationStatus(rawStatus) ? rawStatus : '';
  const applications = listLeagueApplications(status || null);
  const counts = {
    all: countLeagueApplications(null),
    new: countLeagueApplications('new'),
    in_progress: countLeagueApplications('in_progress'),
    accepted: countLeagueApplications('accepted'),
    rejected: countLeagueApplications('rejected'),
  };
  const vkOn = vkConfigured();
  const vkTarget = vkNotifyPeerId();

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Обращения к лиге</div>
          <h1 className="admin-title">Заявки в лигу</h1>
          <div className="admin-sub">
            Заявки с публичной страницы «Вступить в лигу»: сохраняются здесь и приходят в ВК на контакт администратора.
            Берите в работу, оставляйте заметки и меняйте статус — всё фиксируется в журнале аудита.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/join" className="btn btn-outline btn-sm" target="_blank">Открыть форму заявки</Link>
          <Link href="/admin/rules" className="btn btn-outline btn-sm">Настройки в «Досье»</Link>
        </div>
      </div>

      {vkOn ? (
        <div className="alert alert--success mb-3" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>
            VK-уведомления включены: новые заявки приходят в личные сообщения ВК на контакт{' '}
            <strong style={{ color: 'var(--silver-50)' }}>{vkTarget}</strong>. Изменить получателя или публичные контакты лиги можно в{' '}
            <Link href="/admin/rules" style={{ textDecoration: 'underline' }}>«Досье и правила» → «Настройки лиги»</Link>.
          </span>
        </div>
      ) : (
        <div className="alert alert--warn mb-3" role="status">
          <AlertCircle size={18} aria-hidden="true" />
          <span>
            Заявки <strong>сохраняются на сайте</strong> и видны ниже, но в ВК пока не отправляются: не задан <code>VK_TOKEN</code> сообщества.
            Добавьте токен сообщества в переменные окружения, а получателя укажите в{' '}
            <Link href="/admin/rules" style={{ textDecoration: 'underline' }}>«Досье и правила» → «VK для уведомлений»</Link>{' '}
            (сейчас: {vkTarget}). Пока токена нет, попытки отправки пишутся в <code>data/vk-notifications.log</code>.
          </span>
        </div>
      )}

      <LeagueApplicationsAdmin applications={applications} status={status} counts={counts} />
    </>
  );
}
