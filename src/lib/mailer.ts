import { run } from './db';
import { nowIso } from './utils';

export interface MailInput {
  to: string;
  subject: string;
  text: string;
  kind?: string;
}

/**
 * Отправка письма. Все письма всегда пишутся в журнал `emails` (исходящий журнал).
 * Если задан RESEND_API_KEY — дополнительно отправляются через Resend API.
 */
export async function sendMail(input: MailInput): Promise<{ delivered: boolean; mode: 'resend' | 'outbox' }> {
  run(
    'INSERT INTO emails (to_email, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?)',
    input.to,
    input.subject,
    input.text,
    input.kind ?? 'generic',
    nowIso(),
  );
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM ?? 'ТАЙМ ВРЕСТ <no-reply@timewrest.ru>';
  if (key) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text }),
      });
      if (res.ok) return { delivered: true, mode: 'resend' };
      console.error('[mailer] Resend API error', res.status, await res.text());
    } catch (err) {
      console.error('[mailer] Resend request failed', err);
    }
  }
  return { delivered: false, mode: 'outbox' };
}

export function appUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
}
