import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { listSeasonMatches } from '@/lib/data';
import { MatchListItem } from '@/components/MatchListItem';

export const metadata: Metadata = {
  title: 'Матчи',
  description: 'Расписание и результаты матчей футбольной лиги «TIME WREST».',
};

export default function MatchesPage() {
  const { upcoming, finished } = listSeasonMatches();

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Матчи</span></div>
          <h1 className="page-head__title">Матчи</h1>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="grid grid-2" style={{ alignItems: 'start' }}>
            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CalendarClock size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Ближайшие матчи
                </h2>
                <span className="tag tag--blue">{upcoming.length}</span>
              </div>
              {upcoming.length > 0 ? upcoming.map((m) => <MatchListItem key={m.id} match={m} />) : (
                <p className="small muted">Запланированных матчей пока нет.</p>
              )}
            </div>

            <div className="card card-pad">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={18} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Результаты
                </h2>
                <span className="tag">{finished.length}</span>
              </div>
              {finished.length > 0 ? finished.map((m) => <MatchListItem key={m.id} match={m} />) : (
                <p className="small muted">Матчей в этом сезоне ещё не было.</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
