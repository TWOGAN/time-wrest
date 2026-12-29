'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle2, ExternalLink, ImageUp, Loader2, Save, Trash2, X } from 'lucide-react';
import { NEWS_CATEGORIES, fromLocalInput, toLocalInput } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface NewsEditorInitial {
  id?: number;
  slug?: string;
  title: string;
  category: 'news' | 'announcement' | 'match' | 'event';
  excerpt: string;
  body: string;
  imageUrl: string;
  linkUrl: string;
  linkLabel: string;
  isPublished: boolean;
  publishedAt: string;
}

export function NewsEditor({ initial }: { initial: NewsEditorInitial }) {
  const router = useRouter();
  const isEdit = !!initial.id;
  const [title, setTitle] = useState(initial.title);
  const [category, setCategory] = useState(initial.category);
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [body, setBody] = useState(initial.body);
  const [imageUrl, setImageUrl] = useState(initial.imageUrl);
  const [linkUrl, setLinkUrl] = useState(initial.linkUrl);
  const [linkLabel, setLinkLabel] = useState(initial.linkLabel);
  const [isPublished, setIsPublished] = useState(initial.isPublished);
  const [publishedAt, setPublishedAt] = useState(initial.publishedAt ? toLocalInput(initial.publishedAt) : toLocalInput(new Date().toISOString()));
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function upload(file: File) {
    setUploading(true);
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', 'news');
    const res = await apiCall('/api/admin/upload', 'POST', fd);
    setUploading(false);
    if (!res.ok) { setError(res.error); return; }
    setImageUrl(String(res.data.url ?? ''));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    const payload = {
      title, category, excerpt: excerpt.trim() || null, body, imageUrl: imageUrl || null,
      linkUrl: linkUrl.trim() || null, linkLabel: linkLabel.trim() || null, isPublished,
      publishedAt: fromLocalInput(publishedAt),
    };
    const res = isEdit ? await apiCall(`/api/admin/news/${initial.id}`, 'PATCH', payload) : await apiCall('/api/admin/news', 'POST', payload);
    setBusy(false);
    if (!res.ok) { setError(res.fields.title || res.fields.body || res.error); return; }
    setSuccess(String(res.data.message ?? 'Сохранено.'));
    if (!isEdit && res.data.newsId) {
      router.push(`/admin/news/${res.data.newsId}`);
      router.refresh();
    } else {
      if (res.data.slug) { /* slug не меняется при редактировании */ }
      router.refresh();
    }
  }

  async function remove() {
    if (!isEdit || !window.confirm('Удалить новость безвозвратно?')) return;
    setBusy(true);
    const res = await apiCall(`/api/admin/news/${initial.id}`, 'DELETE');
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    router.push('/admin/news');
    router.refresh();
  }

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-head">
        <div>
          <Link href="/admin/news" className="link-arrow" style={{ fontSize: '0.78rem' }}><ArrowLeft size={14} aria-hidden="true" /> К списку новостей</Link>
          <h1 className="admin-title" style={{ marginTop: 6 }}>{isEdit ? `Редактирование новости #${initial.id}` : 'Новая новость'}</h1>
          <div className="admin-sub">Пост в стиле соцсетей: заголовок, фото или ссылка, текст. Опубликованные новости появляются в ленте и доступны для лайков.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isEdit && isPublished && initial.slug && (
            <Link href={`/news/${initial.slug}`} target="_blank" className="btn btn-outline btn-sm"><ExternalLink size={14} aria-hidden="true" /> Открыть на сайте</Link>
          )}
          {isEdit && <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy}><Trash2 size={14} aria-hidden="true" /> Удалить</button>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} {isPublished ? 'Сохранить и опубликовать' : 'Сохранить черновик'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert--error mb-3" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{error}</span></div>}
      {success && <div className="alert alert--success mb-3" role="status"><CheckCircle2 size={18} aria-hidden="true" /><span>{success}</span></div>}

      <div className="grid grid-2-1" style={{ alignItems: 'start' }}>
        <div className="admin-card">
          <div className="admin-card__title">Содержание</div>
          <div className="field mb-2">
            <label className="label" htmlFor="ne-title">Заголовок <span className="req">*</span></label>
            <input id="ne-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={4} maxLength={160} placeholder="О чём новость?" />
          </div>
          <div className="form-grid mb-2">
            <div className="field">
              <label className="label" htmlFor="ne-cat">Категория</label>
              <select id="ne-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                {Object.entries(NEWS_CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="ne-date">Дата публикации (МСК)</label>
              <input id="ne-date" className="input" type="datetime-local" value={publishedAt} onChange={(e) => setPublishedAt(e.target.value)} />
            </div>
          </div>
          <div className="field mb-2">
            <label className="label" htmlFor="ne-excerpt">Краткое описание (лид)</label>
            <textarea id="ne-excerpt" className="textarea" style={{ minHeight: 64 }} maxLength={400} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Пара предложений для карточки в ленте" />
          </div>
          <div className="field">
            <label className="label" htmlFor="ne-body">Текст новости <span className="req">*</span></label>
            <textarea id="ne-body" className="textarea" style={{ minHeight: 280, lineHeight: 1.6 }} value={body} onChange={(e) => setBody(e.target.value)} required minLength={20} maxLength={20000} placeholder="Полный текст. Абзацы разделяйте пустой строкой." />
            <span className="hint">Абзацы разделяются пустой строкой. HTML не поддерживается — текст выводится безопасно.</span>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 14 }}>
          <div className="admin-card">
            <div className="admin-card__title">Публикация</div>
            <label className="checkbox-row mb-2">
              <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
              <span><strong>Опубликовать</strong> — новость появится в ленте, станет доступна для лайков и попадёт в sitemap.</span>
            </label>
            <div className="hint">Черновик виден только сотрудникам лиги (по прямой ссылке).</div>
          </div>

          <div className="admin-card">
            <div className="admin-card__title">Фото / обложка</div>
            {imageUrl ? (
              <div style={{ position: 'relative', marginBottom: 10 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt="Обложка новости" style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', border: '1px solid var(--border)', borderRadius: 6 }} />
                <button type="button" className="btn btn-danger btn-sm" style={{ position: 'absolute', top: 8, right: 8 }} onClick={() => setImageUrl('')}><X size={13} aria-hidden="true" /> Убрать</button>
              </div>
            ) : (
              <div className="empty-state" style={{ padding: '18px 10px', marginBottom: 10 }}><span className="small">Обложка не выбрана</span></div>
            )}
            <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
              {uploading ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <ImageUp size={14} aria-hidden="true" />} {uploading ? 'Загрузка…' : 'Загрузить изображение'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} />
            </label>
            <span className="hint" style={{ display: 'block', marginTop: 6 }}>JPG, PNG, WebP, GIF до 6 МБ. Рекомендуемый размер 1200×750 (16:10).</span>
            <div className="field" style={{ marginTop: 10 }}>
              <label className="label" htmlFor="ne-image">…или ссылка на изображение</label>
              <input id="ne-image" className="input" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://… или /media/…" maxLength={500} />
            </div>
          </div>

          <div className="admin-card">
            <div className="admin-card__title">Ссылка под постом</div>
            <div className="field mb-2">
              <label className="label" htmlFor="ne-link">URL (например, на просмотр матча)</label>
              <input id="ne-link" className="input" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://… или /matches/12" maxLength={500} />
            </div>
            <div className="field">
              <label className="label" htmlFor="ne-link-label">Текст кнопки</label>
              <input id="ne-link-label" className="input" value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="Смотреть матч" maxLength={80} />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
