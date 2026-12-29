import { NextResponse } from 'next/server';
import { get } from '@/lib/db';
import { getCurrentSeason } from '@/lib/season';

/** Health-check для хостинга и мониторинга: проверяет доступность БД и активный сезон. */
export async function GET() {
  try {
    get('SELECT 1 AS ok');
    const season = getCurrentSeason();
    return NextResponse.json({
      ok: true,
      service: 'time-wrest-league',
      time: new Date().toISOString(),
      season: season ? { name: season.name, endsAt: season.endsAt } : null,
    });
  } catch (err) {
    console.error('[health] Ошибка проверки:', err);
    return NextResponse.json({ ok: false, error: 'database_unavailable' }, { status: 503 });
  }
}
