'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Edit3, ImageUp, Loader2, Save, X } from 'lucide-react';
import { apiCall } from '@/components/account/shared';

export interface TeamQuickEditData {
  id: number;
  name: string;
  city: string | null;
  description: string | null;
  logoUrl: string | null;
}

/** Кнопка «Редактировать команду» прямо в профиле — видна только администратору. */
export function AdminTeamQuickEdit({ team }: { team: TeamQuickEditData }) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: team.name, city: '', description: '', logoUrl: '' });
  const [busy, setBusy] = useState<string | null>(null);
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
    setForm({ name: team.name, city: team.city ?? '', description: team.description ?? '', logoUrl: team.logoUrl ?? '' });
    setError('');
    setDone('');
    setOpen(true);
  }

  async function uploadLogo(file: File) {
    setBusy('logo');
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', 'teams');
    const res = await apiCall('/api/admin/upload', 'POST', fd);
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    setForm((f) => ({ ...f, logoUrl: String(res.data.url ?? '') }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy('save');
    setError('');
    const res = await apiCall(`/api/admin/teams/${team.id}`, 'PATCH', {
      name: form.name,
      city: form.city || null,
      description: form.description || null,
      logoUrl: form.logoUrl || null,
    });
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    setOpen(false);
    setDone(String(res.data.message ?? 'Команда сохранена.'));
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-outline btn-sm" onClick={openModal} aria-haspopup="dialog">
          <Edit3 size={14} aria-hidden="true" /> Редактировать команду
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
          <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="team-quick-edit-title">
            <button type="button" className="modal__close" onClick={() => setOpen(false)} aria-label="Закрыть окно">
              <X size={18} aria-hidden="true" />
            </button>
            <div className="eyebrow">Редактирование · команда</div>
            <h2 id="team-quick-edit-title" className="modal__title" style={{ marginTop: 6 }}>{team.name}</h2>
            {error && <div className="alert alert--error mb-2" role="alert"><span>{error}</span></div>}
            <form onSubmit={save}>
              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="tqe-name">Название</label>
                  <input id="tqe-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={40} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="tqe-city">Город</label>
                  <input id="tqe-city" className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={60} />
                </div>
                <div className="field span-2">
                  <label className="label" htmlFor="tqe-desc">Описание</label>
                  <textarea id="tqe-desc" className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={600} />
                </div>
                <div className="field span-2">
                  <label className="label" htmlFor="tqe-logo">Логотип (URL или загрузка)</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {form.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={form.logoUrl} alt="" width={36} height={40} style={{ objectFit: 'contain', flex: 'none' }} />
                    )}
                    <input id="tqe-logo" className="input" style={{ flex: '1 1 220px' }} value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} placeholder="/media/teams/storm.svg или https://…" />
                    <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                      {busy === 'logo' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <ImageUp size={14} aria-hidden="true" />} Загрузить
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = ''; }} />
                    </label>
                  </div>
                  <span className="hint">JPG/PNG/WebP/GIF до 2 МБ. Логотип также может загрузить капитан команды в кабинете.</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
                <button type="submit" className="btn btn-primary" disabled={busy === 'save' || busy === 'logo'}>
                  {busy === 'save' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Сохранить
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Отмена</button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
