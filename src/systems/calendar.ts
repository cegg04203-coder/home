import type { ChristmasMode } from '../types';

export interface HolidayCountdown {
  name: string;
  icon: string;
  dateStr: string;
  daysLeft: number;
  isToday: boolean;
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatChineseDate(d: Date = new Date()): string {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekdays[d.getDay()]}`;
}

export function formatShortDate(d: Date = new Date()): string {
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export type FestivalPhase = 'none' | 'eve' | 'day';

/**
 * Automatically detects 12/24 Christmas Eve or 12/25 Christmas Day,
 * or respects manual dual-day preview toggles ('eve' / 'day') from the Calendar!
 */
export function getChristmasFestivalPhase(
  mode: ChristmasMode,
  now: Date = new Date()
): FestivalPhase {
  if (mode === 'eve') return 'eve';
  if (mode === 'day') return 'day';
  if (mode === 'off') return 'none';
  const month = now.getMonth() + 1;
  const day = now.getDate();
  if (month === 12 && day === 24) return 'eve';
  if (month === 12 && day === 25) return 'day';
  if (mode === 'on') return 'day';
  return 'none';
}

/**
 * Activates cozy Christmas decor during Dec 10–28 automatically or whenever Eve/Day/On mode is active.
 */
export function isChristmasActive(mode: ChristmasMode, now: Date = new Date()): boolean {
  if (mode === 'on' || mode === 'eve' || mode === 'day') return true;
  if (mode === 'off') return false;
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return month === 12 && day >= 10 && day <= 28;
}

/** Lightly fold/seal wish card text for Eve privacy until Christmas Day unwrapping */
export function sealWishText(plain: string): string {
  const bytes = new TextEncoder().encode(plain.trim().slice(0, 140));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] ^ 0x5a);
  }
  return `XMAS1:${btoa(bin)}`;
}

export function unsealWishText(sealed: string): string {
  if (!sealed) return '';
  if (!sealed.startsWith('XMAS1:')) return sealed;
  try {
    const bin = atob(sealed.slice(6));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i) ^ 0x5a;
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return sealed;
  }
}

export function getUpcomingHolidays(now: Date = new Date()): HolidayCountdown[] {
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targets = [
    { name: '圣诞节', icon: '🎄', month: 12, day: 25 },
    { name: '平安夜', icon: '🍎', month: 12, day: 24 },
    { name: '元旦新年', icon: '🎆', month: 1, day: 1 },
    { name: '情人节', icon: '💝', month: 2, day: 14 },
  ];

  return targets
    .map((t) => {
      let targetDate = new Date(now.getFullYear(), t.month - 1, t.day);
      if (targetDate.getTime() < todayMid) {
        targetDate = new Date(now.getFullYear() + 1, t.month - 1, t.day);
      }
      const daysLeft = Math.round((targetDate.getTime() - todayMid) / 86_400_000);
      return {
        name: t.name,
        icon: t.icon,
        dateStr: `${targetDate.getMonth() + 1}月${targetDate.getDate()}日`,
        daysLeft,
        isToday: daysLeft === 0,
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export function getBuiltInHolidayLabel(month: number, day: number): string | null {
  if (month === 12 && day === 24) return '🍎 平安夜';
  if (month === 12 && day === 25) return '🎄 圣诞节';
  if (month === 1 && day === 1) return '🎆 元旦';
  if (month === 2 && day === 14) return '💝 情人节';
  return null;
}
