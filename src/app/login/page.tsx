import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { firstParam, type SearchParams } from '@/lib/api';
import { LoginFlow } from '@/components/auth/LoginFlow';

export const metadata: Metadata = {
  title: 'Вход в аккаунт',
  description: 'Выберите роль — гость, игрок или работник лиги — и войдите в личный кабинет «ТАЙМ ВРЕСТ».',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getSessionUser();
  const sp = await searchParams;
  const next = firstParam(sp.next, '');
  if (user) redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/account');
  const role = firstParam(sp.role, '');
  const demoHints = process.env.DEMO_HINTS === 'true' && process.env.NODE_ENV !== 'production';
  return (
    <div className="page-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
      <div className="container" style={{ paddingBottom: 'clamp(30px, 5vw, 60px)' }}>
        <LoginFlow initialRole={role} next={next} demoHints={demoHints} />
      </div>
    </div>
  );
}
