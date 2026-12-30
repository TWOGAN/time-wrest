'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { cn } from '@/lib/format';

interface Props {
  /** URL API-обработчика лайка (POST) */
  endpoint: string;
  initialLiked: boolean;
  initialCount: number;
  canLike: boolean;
  size?: 'sm' | 'md';
  label?: string;
  /** Куда вернуть после входа (по умолчанию — текущая страница) */
  loginNext?: string;
}

export function LikeButton({ endpoint, initialLiked, initialCount, canLike, size = 'md', label = 'Нравится', loginNext }: Props) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  async function toggle() {
    if (!canLike) {
      router.push(`/login?next=${encodeURIComponent(loginNext ?? pathname ?? '/')}`);
      return;
    }
    if (busy) return;
    const nextLiked = !liked;
    setLiked(nextLiked);
    setCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    setBusy(true);
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      if (res.status === 401) {
        setLiked(liked);
        setCount((c) => Math.max(0, c + (nextLiked ? -1 : 1)));
        router.push(`/login?next=${encodeURIComponent(loginNext ?? pathname ?? '/')}`);
        return;
      }
      if (!res.ok) throw new Error('like failed');
      const data = (await res.json()) as { liked: boolean; count: number };
      setLiked(data.liked);
      setCount(data.count);
    } catch {
      setLiked(liked);
      setCount((c) => Math.max(0, c + (nextLiked ? -1 : 1)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={cn('like-btn', liked && 'like-btn--liked')}
      onClick={toggle}
      aria-pressed={liked}
      aria-label={liked ? `Убрать лайк (${label})` : canLike ? `Поставить лайк (${label})` : 'Войдите, чтобы поставить лайк'}
      title={canLike ? (liked ? 'Убрать лайк' : 'Нравится') : 'Войдите, чтобы поставить лайк'}
      style={size === 'sm' ? { padding: '0.3rem 0.55rem', fontSize: '0.78rem' } : undefined}
    >
      <Heart size={size === 'sm' ? 14 : 16} aria-hidden="true" fill={liked ? 'currentColor' : 'none'} />
      <span>{label}</span>
      <span aria-live="polite">{count}</span>
    </button>
  );
}
