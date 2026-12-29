import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { firstParam, type SearchParams } from '@/lib/api';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = {
  title: 'Регистрация',
  description: 'Самостоятельная регистрация игрока или болельщика в футбольной лиге «ТАЙМ ВРЕСТ».',
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getSessionUser();
  if (user) redirect('/account');
  const sp = await searchParams;
  const role = firstParam(sp.role, 'player') === 'guest' ? 'guest' : 'player';
  const next = firstParam(sp.next, '');
  return (
    <div className="page-head" style={{ paddingBottom: 0 }}>
      <div className="container container-narrow" style={{ paddingBottom: 'clamp(30px, 5vw, 60px)' }}>
        <div className="eyebrow">Регистрация</div>
        <h1 className="page-head__title">Вступай в игру</h1>
        <p className="page-head__sub">
          {role === 'player'
            ? 'Аккаунт игрока: спортивный профиль, команда, статистика и рейтинг. После регистрации вы попадёте во вкладку «Команда» — там можно создать свою команду или вступить в существующую.'
            : 'Аккаунт гостя-болельщика: лайки под новостями, донаты и спонсорство. В любой момент можно активировать игровой профиль в личном кабинете.'}
        </p>
        <div style={{ marginTop: 24 }}>
          <RegisterForm initialRole={role} next={next} />
        </div>
      </div>
    </div>
  );
}
