import type { PastelColorKey } from '@/types';

export interface PastelColorToken {
  key: PastelColorKey;
  labelTh: string;
  bg: string;
  text: string;
  dot: string;
}

export const PASTEL_PALETTE: Record<PastelColorKey, PastelColorToken> = {
  sage: {
    key: 'sage',
    labelTh: 'เขียวเสจ',
    bg: 'var(--pastel-sage-bg)',
    text: 'var(--pastel-sage-text)',
    dot: 'var(--pastel-sage-dot)',
  },
  sky: {
    key: 'sky',
    labelTh: 'ฟ้าอ่อน',
    bg: 'var(--pastel-sky-bg)',
    text: 'var(--pastel-sky-text)',
    dot: 'var(--pastel-sky-dot)',
  },
  lavender: {
    key: 'lavender',
    labelTh: 'ม่วงลาเวนเดอร์',
    bg: 'var(--pastel-lavender-bg)',
    text: 'var(--pastel-lavender-text)',
    dot: 'var(--pastel-lavender-dot)',
  },
  peach: {
    key: 'peach',
    labelTh: 'พีชอุ่น',
    bg: 'var(--pastel-peach-bg)',
    text: 'var(--pastel-peach-text)',
    dot: 'var(--pastel-peach-dot)',
  },
  butter: {
    key: 'butter',
    labelTh: 'เหลืองครีม',
    bg: 'var(--pastel-butter-bg)',
    text: 'var(--pastel-butter-text)',
    dot: 'var(--pastel-butter-dot)',
  },
  rose: {
    key: 'rose',
    labelTh: 'ชมพูกุหลาบ',
    bg: 'var(--pastel-rose-bg)',
    text: 'var(--pastel-rose-text)',
    dot: 'var(--pastel-rose-dot)',
  },
  stone: {
    key: 'stone',
    labelTh: 'เทาหิน',
    bg: 'var(--pastel-stone-bg)',
    text: 'var(--pastel-stone-text)',
    dot: 'var(--pastel-stone-dot)',
  },
};

export const PASTEL_PALETTE_LIST: readonly PastelColorToken[] = Object.values(PASTEL_PALETTE);
