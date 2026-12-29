import { hmacHex, signToken, timingSafeEqualStr, verifyToken } from './auth';

/**
 * Встроенная CAPTCHA для регистрации (без внешних сервисов).
 * Вопрос + подписанный HMAC-токен с одноразовым nonce; ответ проверяется на сервере.
 * В продакшене при желании легко заменить на Cloudflare Turnstile (см. README).
 */

const usedNonces = globalThis as unknown as { __twCaptchaUsed?: Map<string, number> };
if (!usedNonces.__twCaptchaUsed) usedNonces.__twCaptchaUsed = new Map<string, number>();

function answerHash(nonce: string, answer: string): string {
  return hmacHex(`captcha:${nonce}:${answer.trim().toLowerCase()}`);
}

export interface CaptchaChallenge {
  question: string;
  token: string;
  expiresInSec: number;
}

export function createCaptcha(): CaptchaChallenge {
  const kind = Math.floor(Math.random() * 3);
  let a: number;
  let b: number;
  let answer: number;
  let question: string;
  if (kind === 0) {
    a = 2 + Math.floor(Math.random() * 9);
    b = 2 + Math.floor(Math.random() * 9);
    answer = a + b;
    question = `Сколько будет ${a} + ${b}?`;
  } else if (kind === 1) {
    a = 6 + Math.floor(Math.random() * 10);
    b = 1 + Math.floor(Math.random() * (a - 2));
    answer = a - b;
    question = `Сколько будет ${a} − ${b}?`;
  } else {
    a = 2 + Math.floor(Math.random() * 6);
    b = 2 + Math.floor(Math.random() * 6);
    answer = a * b;
    question = `Сколько будет ${a} × ${b}?`;
  }
  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const token = signToken({ typ: 'captcha', n: nonce, a: answerHash(nonce, String(answer)) }, 600);
  return { question, token, expiresInSec: 600 };
}

export function verifyCaptcha(token: string | undefined | null, answer: string | undefined | null): boolean {
  if (!token || !answer) return false;
  const payload = verifyToken<{ typ?: string; n?: string; a?: string }>(token);
  if (!payload || payload.typ !== 'captcha' || !payload.n || !payload.a) return false;
  const used = usedNonces.__twCaptchaUsed!;
  const now = Date.now();
  for (const [k, exp] of used) if (exp < now) used.delete(k);
  if (used.has(payload.n)) return false;
  const ok = timingSafeEqualStr(payload.a, answerHash(payload.n, answer));
  if (ok) used.set(payload.n, now + 11 * 60 * 1000);
  return ok;
}
