import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/auth/PasswordForms';

export const metadata: Metadata = { title: 'Восстановление пароля', description: 'Восстановление доступа к аккаунту «TIME WREST».' };

export default function ForgotPasswordPage() {
  return (
    <div className="page-head" style={{ paddingBottom: 0 }}>
      <div className="container" style={{ maxWidth: 560, paddingBottom: 'clamp(30px, 5vw, 60px)' }}>
        <div className="eyebrow">Доступ к аккаунту</div>
        <h1 className="page-head__title" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', marginBottom: 20 }}>Забыли пароль?</h1>
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
