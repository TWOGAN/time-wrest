'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Edit3, Loader2, Save, X } from 'lucide-react';
import { POSITIONS } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface PlayerQuickEditData {
  id: number;
  name: string;
  position: string;
  number: number | null;
  bio: string | null;
}

/** Кнопка «Редактировать игрока» прямо в профиле — видна только администратору. */
export function AdminPlayerQuickEdit({ player }: { player: PlayerQuickEditData }) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ displayName: player.name, position: player.position, number: '', bio: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  function openModal() {
    setForm({
      displayName: player.name,
      position: player.position,
      number: player.number != null ? String(player.number) : '',
      bio: player.bio ?? '',
    });
    setError('');
    setDone('');
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await apiCall(`/api/admin/players/${player.id}`, 'PATCH', {
      displayName: form.displayName,
      position: form.position,
      number: form.number === '' ? null : Number(form.number),
      bio: form.bio || null,
    });
    setBusy(false);
    if (!res.ok) { setError(res.fields.number || res.error); return; }
    setOpen(false);
    setDone(String(res.data.message ?? 'Карточка игрока сохранена.'));
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-outline btn-sm" onClick={openModal} aria-haspopup="dialog">
          <Edit3 size={14} aria-hidden="true" /> Редактировать игрока
        </button>
        <span className="tiny dim">режим администратора</span>
      </div>
      {done && !open && (
        <div className="alert alert--success" role="status" style={{ marginTop: 10 }}>
          <CheckCircle2 size={16} aria-hidden="true" /><span>{done}</span>
        </div>
      )}

      {open && mounted && createPortal(
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="player-quick-edit-title">
            <button type="button" className="modal__close" onClick={() => setOpen(false)} aria-label="Закрыть окно">
              <X size={18} aria-hidden="true" />
            </button>
            <div className="eyebrow">Редактирование · игрок</div>
            <h2 id="player-quick-edit-title" className="modal__title" style={{ marginTop: 6 }}>{player.name}</h2>
            {error && <div className="alert alert--error mb-2" role="alert"><span>{error}</span></div>}
            <form onSubmit={save}>
              <div className="form-grid">
                <div className="field span-2">
                  <label className="label" htmlFor="pqe-name">Имя и фамилия</label>
                  <input id="pqe-name" className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required minLength={2} maxLength={50} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="pqe-pos">Позиция</label>
                  <select id="pqe-pos" className="select" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })}>
                    {Object.entries(POSITIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="pqe-num">Игровой номер</label>
                  <input id="pqe-num" className="input" type="number" min={0} max={99} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="0–99" />
                </div>
                <div className="field span-2">
                  <label className="label" htmlFor="pqe-bio">О себе</label>
                  <textarea id="pqe-bio" className="textarea" maxLength={500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Сохранить
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Отмена</button>
              </div>
              <p className="hint" style={{ marginTop: 10 }}>Голы, ассисты и очки меняются через редактирование матчей — в разделе «Матчи и статистика».</p>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
