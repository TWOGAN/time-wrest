import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { route, getIp } from '@/lib/api';
import { assertPermission, getSessionUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { logAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

/**
 * Скачать резервную копию SQLite-базы (безопасно на «живой» базе: VACUUM INTO).
 * Доступно только администратору. Файлы загрузок (`/app/data/uploads`) в копию не входят —
 * их нужно сохранять отдельно (например, через SFTP/volume).
 */
export const GET = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'audit.view');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const tmp = path.join(os.tmpdir(), `timewrest-backup-${stamp}-${process.pid}.db`);
  try {
    const escaped = tmp.replace(/'/g, "''");
    getDb().exec(`VACUUM INTO '${escaped}'`);
    const buf = fs.readFileSync(tmp);
    logAudit({
      adminId: admin.id,
      adminName: admin.displayName,
      action: 'backup.download',
      entityType: 'system',
      summary: `Скачана резервная копия БД (${(buf.length / 1024).toFixed(0)} КБ)`,
      ip: getIp(req),
    });
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="timewrest-backup-${stamp}.db"`,
        'Cache-Control': 'no-store',
        'Content-Length': String(buf.length),
      },
    });
  } finally {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* не критично */
    }
  }
});
