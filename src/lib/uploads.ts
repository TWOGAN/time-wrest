import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getDataDir } from './db';
import { ApiError } from './errors';

export type UploadPurpose = 'avatars' | 'teams' | 'news' | 'sponsors' | 'staff';

const PURPOSE_LIMITS: Record<UploadPurpose, number> = {
  avatars: 2 * 1024 * 1024,
  teams: 2 * 1024 * 1024,
  sponsors: 2 * 1024 * 1024,
  staff: 2 * 1024 * 1024,
  news: 6 * 1024 * 1024,
};

interface Detected {
  ext: 'jpg' | 'png' | 'webp' | 'gif';
  mime: string;
}

/** Определение типа изображения по «магическим байтам» (не доверяем расширению и Content-Type). */
export function detectImageType(buf: Buffer): Detected | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (buf.length >= 6 && (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a')) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  return null;
}

export const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

export function uploadsDir(): string {
  const dir = path.join(getDataDir(), 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Сохранить загруженное изображение. SVG запрещён (XSS), только jpg/png/webp/gif. */
export async function saveUploadedImage(file: unknown, purpose: UploadPurpose): Promise<string> {
  if (!(file instanceof File)) {
    throw new ApiError(400, 'Файл не передан.');
  }
  const limit = PURPOSE_LIMITS[purpose];
  if (file.size === 0) throw new ApiError(400, 'Файл пустой.');
  if (file.size > limit) {
    throw new ApiError(413, `Файл слишком большой. Максимум — ${Math.round(limit / 1024 / 1024)} МБ.`);
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const detected = detectImageType(buf);
  if (!detected) {
    throw new ApiError(415, 'Поддерживаются только изображения JPG, PNG, WebP и GIF.');
  }
  const dir = path.join(uploadsDir(), purpose);
  fs.mkdirSync(dir, { recursive: true });
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}.${detected.ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `/uploads/${purpose}/${name}`;
}

/** Безопасно прочитать файл из каталога uploads (защита от path traversal). */
export function resolveUploadPath(segments: string[]): string | null {
  if (segments.length === 0) return null;
  const base = uploadsDir();
  const target = path.resolve(base, ...segments);
  if (!target.startsWith(base + path.sep)) return null;
  return target;
}
