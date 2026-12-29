import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { ApiError } from './errors';

export function getIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? '127.0.0.1';
}

/** Защита от CSRF: для изменяющих запросов Origin (если есть) должен совпадать с хостом. */
export function assertSameOrigin(req: Request): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ApiError(403, 'Некорректный источник запроса.', { code: 'csrf' });
    }
    if (!host || originHost !== host) {
      throw new ApiError(403, 'Запрос с недопустимого источника (CSRF).', { code: 'csrf' });
    }
    return;
  }
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') {
    throw new ApiError(403, 'Кросс-сайтовые запросы запрещены.', { code: 'csrf' });
  }
}

type Handler<P> = (req: NextRequest, ctx: { params: P }) => Promise<Response> | Response;

/**
 * Обёртка для Route Handlers: проверка Origin, обработка ошибок, единый JSON-формат ошибок.
 */
export function route<P extends Record<string, string> = Record<string, never>>(handler: Handler<P>) {
  return async (req: NextRequest, ctx: { params?: Promise<P> } = {}) => {
    try {
      assertSameOrigin(req);
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await handler(req, { params });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: err.message, code: err.code, fields: err.fields, details: err.details },
      { status: err.status },
    );
  }
  console.error('[api] Необработанная ошибка:', err);
  return NextResponse.json(
    { error: 'Внутренняя ошибка сервера. Мы уже записали её в журнал.', code: 'internal' },
    { status: 500 },
  );
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, 'Некорректный JSON в теле запроса.');
  }
  return validateWith(schema, raw);
}

export function validateWith<T>(schema: ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  const first = parsed.error.issues[0];
  throw new ApiError(422, first ? `Проверьте поля формы: ${first.message}` : 'Некорректные данные.', {
    code: 'validation',
    fields,
  });
}

export function ok<T extends Record<string, unknown>>(data: T = {} as T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, ...data }, init);
}

/** Удобный разбор query-параметров страницы. */
export type SearchParams = Record<string, string | string[] | undefined>;

export function firstParam(v: string | string[] | undefined, fallback = ''): string {
  if (Array.isArray(v)) return v[0] ?? fallback;
  return v ?? fallback;
}
