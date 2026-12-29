import type { Metadata } from 'next';
import { firstParam, type SearchParams } from '@/lib/api';
import { ResetPasswordForm } from '@/components/auth/PasswordForms';

export const metadata: Metadata = { title: 'Новый пароль', robots: { index: false, follow: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const token = firstParam(sp.token, '');
  return (
    <div className="page-head" style={{ paddingBottom: 0 }}>
      <div className="container" style={{ maxWidth: 560, paddingBottom: 'clamp(30px, 5vw, 60px)' }}>
        <div className="eyebrow">Доступ к аккаунту</div>
        <h1 className="page-head__title" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', marginBottom: 20 }}>Сброс пароля</h1>
        <ResetPasswordForm token={token} />
      </div>
    </div>
  );
}
