import fs from 'node:fs';
import path from 'node:path';
import type { NextRequest } from 'next/server';
import { resolveUploadPath, MIME_BY_EXT } from '@/lib/uploads';

/** Раздача загруженных изображений из DATA_DIR/uploads (вне public, с проверкой пути). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  const decoded = (segments ?? []).map((s) => decodeURIComponent(s));
  const file = resolveUploadPath(decoded);
  if (!file) return new Response('Not found', { status: 404 });
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return new Response('Not found', { status: 404 });
    const data = fs.readFileSync(file);
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(data.length),
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
