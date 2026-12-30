import { NextResponse } from 'next/server';
import { ensureCurrentSeason } from '@/lib/season';
import { formatDate } from '@/lib/format';
import { timingSafeEqualStr } from '@/lib/auth';

/** Внешний планировщик (cron): проверяет срок сезона; следующий сезон создаётся ожидающим запуска администратором. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = req.headers.get('x-cron-secret') ?? (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!secret || !provided || !timingSafeEqualStr(provided, secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const season = ensureCurrentSeason();
  return NextResponse.json({ ok: true, season: { id: season.id, name: season.name, startsAt: season.startsAt, endsAt: season.endsAt }, period: formatDate(season.endsAt) });
}

export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}
