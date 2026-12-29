export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  fields?: Record<string, string>;

  constructor(status: number, message: string, opts: { code?: string; details?: unknown; fields?: Record<string, string> } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = opts.code;
    this.details = opts.details;
    this.fields = opts.fields;
  }
}

export function badRequest(message: string, fields?: Record<string, string>): ApiError {
  return new ApiError(400, message, { fields });
}

export function unauthorized(message = 'Требуется вход в аккаунт.'): ApiError {
  return new ApiError(401, message, { code: 'unauthorized' });
}

export function forbidden(message = 'Недостаточно прав для этого действия.'): ApiError {
  return new ApiError(403, message, { code: 'forbidden' });
}

export function notFound(message = 'Не найдено.'): ApiError {
  return new ApiError(404, message, { code: 'not_found' });
}

export function conflict(message: string, fields?: Record<string, string>): ApiError {
  return new ApiError(409, message, { code: 'conflict', fields });
}

export function tooMany(message = 'Слишком много попыток. Попробуйте позже.'): ApiError {
  return new ApiError(429, message, { code: 'rate_limited' });
}
