'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, Cookie, Download, ImageUp, KeyRound, Loader2, LogOut, Save, ShieldAlert, Trash2, User,
} from 'lucide-react';
import type { AccountData } from '@/lib/account-types';
import { formatDate, POSITIONS } from '@/lib/format';
import { Avatar } from '@/components/Avatar';
import { apiCall, type Notify } from './shared';

function ageFrom(dateStr: string): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

export function SettingsTab({ data, notify }: { data: AccountData; notify: Notify }) {
  const router = useRouter();
  const { user, player } = data;

  // Профиль
  const [displayName, setDisplayName] = useState(user.displayName);
  const [birthDate, setBirthDate] = useState(user.birthDate ? user.birthDate.slice(0, 10) : '');
  const [parentalConsent, setParentalConsent] = useState(user.parentalConsent);
  const [position, setPosition] = useState(player?.position ?? 'MID');
  const [number, setNumber] = useState(player?.number != null ? String(player.number) : '');
  const [bio, setBio] = useState(player?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const age = ageFrom(birthDate);
  const isMinor = age !== null && age < 18;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload: Record<string, unknown> = {
      displayName, birthDate: birthDate || null, parentalConsent: isMinor ? parentalConsent : false,
    };
    if (player) {
      payload.position = position;
      payload.number = number === '' ? null : Number(number);
      payload.bio = bio || null;
    }
    const res = await apiCall('/api/account', 'PATCH', payload);
    setSaving(false);
    if (!res.ok) { notify('error', res.error); return; }
    notify('success', 'Профиль сохранён.');
    router.refresh();
  }

  async function uploadAvatar(file: File) {
    setAvatarBusy(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiCall('/api/account/avatar', 'POST', fd);
    setAvatarBusy(false);
    if (!res.ok) { notify('error', res.error); return; }
    notify('success', 'Фото профиля обновлено.');
    router.refresh();
  }

  // Пароль
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPw !== newPw2) { notify('error', 'Новые пароли не совпадают.'); return; }
    setPwBusy(true);
    const res = await apiCall('/api/account/password', 'POST', { currentPassword: curPw, newPassword: newPw });
    setPwBusy(false);
    if (!res.ok) { notify('error', res.error); return; }
    setCurPw(''); setNewPw(''); setNewPw2('');
    notify('success', String(res.data.message ?? 'Пароль изменён.'));
    router.refresh();
  }

  // Сессии
  const [logoutBusy, setLogoutBusy] = useState(false);
  async function logoutAll() {
    if (!window.confirm('Выйти со всех устройств? Все активные сессии, кроме текущей, будут завершены, а текущая — тоже потребует повторного входа.')) return;
    setLogoutBusy(true);
    await apiCall('/api/auth/logout-all', 'POST');
    setLogoutBusy(false);
    router.push('/login');
    router.refresh();
  }

  // Удаление аккаунта
  const [delPw, setDelPw] = useState('');
  const [delConfirm, setDelConfirm] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState('');

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDelError('');
    if (!delConfirm) { setDelError('Подтвердите удаление аккаунта.'); return; }
    setDelBusy(true);
    const res = await apiCall('/api/account', 'DELETE', { password: delPw });
    setDelBusy(false);
    if (!res.ok) { setDelError(res.error); return; }
    router.push('/');
    router.refresh();
  }

  return (
    <div style={{ display: 'grid', gap: 'clamp(14px, 2vw, 20px)' }}>
      {/* Профиль */}
      <form onSubmit={saveProfile} className="card card-pad" noValidate>
        <h3 style={{ fontSize: '1.35rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><User size={18} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> Профиль</h3>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <Avatar name={displayName || user.displayName} src={user.avatarUrl} size="lg" />
          <div>
            <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
              {avatarBusy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <ImageUp size={15} aria-hidden="true" />} {avatarBusy ? 'Загрузка…' : 'Сменить фото'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ''; }} />
            </label>
            <div className="hint" style={{ marginTop: 4 }}>JPG, PNG, WebP или GIF до 2 МБ. Фото видно в рейтинге и на странице игрока.</div>
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="set-name">Имя и фамилия <span className="req">*</span></label>
            <input id="set-name" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required minLength={2} maxLength={50} />
          </div>
          <div className="field">
            <label className="label" htmlFor="set-birth">Дата рождения</label>
            <input id="set-birth" className="input" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} min="1920-01-01" max="2020-12-31" />
            <span className="hint">Для игроков младше 18 лет нужно согласие родителей.</span>
          </div>
          {isMinor && (
            <div className="field span-2">
              <label className="checkbox-row" style={{ padding: '10px 12px', border: '1px solid rgba(242,184,75,.4)', background: 'rgba(242,184,75,.08)' }}>
                <input type="checkbox" checked={parentalConsent} onChange={(e) => setParentalConsent(e.target.checked)} />
                <span>Подтверждаю <strong>согласие родителей (законных представителей)</strong> на участие и обработку персональных данных.</span>
              </label>
            </div>
          )}
          {player && (
            <>
              <div className="field">
                <label className="label" htmlFor="set-pos">Позиция</label>
                <select id="set-pos" className="select" value={position} onChange={(e) => setPosition(e.target.value)}>
                  {Object.entries(POSITIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="set-num">Игровой номер</label>
                <input id="set-num" className="input" type="number" min={0} max={99} value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Например, 10" />
              </div>
              <div className="field span-2">
                <label className="label" htmlFor="set-bio">О себе (необязательно)</label>
                <textarea id="set-bio" className="textarea" style={{ minHeight: 76 }} maxLength={500} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Стиль игры, сильные стороны, опыт…" />
              </div>
            </>
          )}
        </div>
        <button type="submit" className="btn btn-primary" style={{ marginTop: 14 }} disabled={saving}>
          {saving ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} Сохранить профиль
        </button>
      </form>

      {/* Пароль */}
      <form onSubmit={changePassword} className="card card-pad" noValidate>
        <h3 style={{ fontSize: '1.35rem', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={18} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Смена пароля</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>После смены пароля все остальные сессии будут завершены. Текущее устройство останется в системе.</p>
        <div className="form-grid">
          <div className="field span-2">
            <label className="label" htmlFor="pw-cur">Текущий пароль</label>
            <input id="pw-cur" className="input" type="password" autoComplete="current-password" value={curPw} onChange={(e) => setCurPw(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="pw-new">Новый пароль</label>
            <input id="pw-new" className="input" type="password" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="От 8 символов, буквы и цифры" required />
          </div>
          <div className="field">
            <label className="label" htmlFor="pw-new2">Повторите новый пароль</label>
            <input id="pw-new2" className="input" type="password" autoComplete="new-password" value={newPw2} onChange={(e) => setNewPw2(e.target.value)} required />
          </div>
        </div>
        <button type="submit" className="btn btn-primary" style={{ marginTop: 14 }} disabled={pwBusy}>
          {pwBusy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <KeyRound size={16} aria-hidden="true" />} Изменить пароль
        </button>
      </form>

      {/* Безопасность и данные */}
      <div className="card card-pad">
        <h3 style={{ fontSize: '1.35rem', marginBottom: 12 }}>Безопасность и данные</h3>
        <div className="grid grid-2" style={{ gap: 10 }}>
          <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
            <div className="flex items-center gap-2 mb-1" style={{ fontWeight: 600, color: 'var(--silver-50)' }}><LogOut size={16} aria-hidden="true" /> Сессии</div>
            <p className="small muted" style={{ marginBottom: 10 }}>Завершить все сессии на всех устройствах, включая это. Понадобится войти заново.</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={logoutAll} disabled={logoutBusy}>
              {logoutBusy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <LogOut size={14} aria-hidden="true" />} Выйти со всех устройств
            </button>
          </div>
          <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
            <div className="flex items-center gap-2 mb-1" style={{ fontWeight: 600, color: 'var(--silver-50)' }}><Download size={16} aria-hidden="true" /> Выгрузка данных</div>
            <p className="small muted" style={{ marginBottom: 10 }}>Скачайте копию своих персональных данных в формате JSON: профиль, команда, статистика, трофеи, лайки.</p>
            <a href="/api/account/export" className="btn btn-outline btn-sm"><Download size={14} aria-hidden="true" /> Скачать мои данные (JSON)</a>
          </div>
          <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
            <div className="flex items-center gap-2 mb-1" style={{ fontWeight: 600, color: 'var(--silver-50)' }}><Cookie size={16} aria-hidden="true" /> Cookie и согласия</div>
            <p className="small muted" style={{ marginBottom: 10 }}>Изменить категории cookie можно в любой момент. Подробности — в <Link href="/privacy#cookies" style={{ textDecoration: 'underline' }}>политике конфиденциальности</Link>.</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => window.dispatchEvent(new Event('tv:open-cookie-settings'))}>Настроить cookie</button>
          </div>
          <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
            <div className="flex items-center gap-2 mb-1" style={{ fontWeight: 600, color: 'var(--silver-50)' }}><AlertCircle size={16} aria-hidden="true" /> Документы</div>
            <p className="small muted" style={{ marginBottom: 8 }}>Аккаунт создан {formatDate(user.createdAt)}. Вы приняли пользовательское соглашение и согласие на обработку ПД.</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/terms" className="btn btn-ghost btn-sm">Соглашение</Link>
              <Link href="/consent" className="btn btn-ghost btn-sm">Согласие на ПД</Link>
              <Link href="/rules" className="btn btn-ghost btn-sm">Правила лиги</Link>
            </div>
          </div>
        </div>
      </div>

      {/* Удаление аккаунта */}
      <form onSubmit={deleteAccount} className="card card-pad" style={{ borderColor: 'rgba(255,93,108,.4)' }} noValidate>
        <h3 style={{ fontSize: '1.35rem', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8, color: '#ff9aa4' }}><ShieldAlert size={18} aria-hidden="true" /> Удаление аккаунта</h3>
        <p className="small muted" style={{ marginBottom: 10 }}>
          Право на удаление данных. Аккаунт, вход и персональные данные (email, имя, фото) будут удалены безвозвратно. Спортивная история (матчи, голы, очки) сохранится обезличенной — как «Удалённый игрок», чтобы таблицы прошлых матчей остались корректными.
          {player && data.team?.isCaptain && data.team.rosterCount > 1 && ' Вы капитан команды: сначала передайте капитанство или исключите остальных игроков.'}
        </p>
        {delError && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{delError}</span></div>}
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="del-pw">Пароль для подтверждения</label>
            <input id="del-pw" className="input" type="password" autoComplete="current-password" value={delPw} onChange={(e) => setDelPw(e.target.value)} required />
          </div>
          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="checkbox-row">
              <input type="checkbox" checked={delConfirm} onChange={(e) => setDelConfirm(e.target.checked)} />
              <span>Я понимаю последствия и хочу удалить аккаунт навсегда.</span>
            </label>
          </div>
        </div>
        <button type="submit" className="btn btn-danger" style={{ marginTop: 12 }} disabled={delBusy || !delConfirm}>
          {delBusy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Удалить аккаунт
        </button>
      </form>
    </div>
  );
}
