export interface ApiResult {
  ok: boolean;
  status: number;
  data: Record<string, unknown>;
  error: string;
  fields: Record<string, string>;
}

export async function apiCall(url: string, method = 'POST', body?: unknown): Promise<ApiResult> {
  try {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const res = await fetch(url, {
      method,
      headers: body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
    let data: Record<string, unknown> = {};
    try { data = (await res.json()) as Record<string, unknown>; } catch { /* ignore */ }
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: typeof data.error === 'string' ? data.error : res.ok ? '' : `Ошибка ${res.status}`,
      fields: (data.fields as Record<string, string>) ?? {},
    };
  } catch {
    return { ok: false, status: 0, data: {}, error: 'Сеть недоступна. Проверьте подключение и попробуйте ещё раз.', fields: {} };
  }
}

export type Notify = (type: 'success' | 'error', text: string) => void;
