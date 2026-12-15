import type { TimeOfDay } from '../types';

/**
 * Maps local device clock (hours/minutes) to the villa's automatic day/night lighting state:
 * - 06:00 – 16:59 -> 'day'   (暖阳白天)
 * - 17:00 – 19:29 -> 'dusk'  (橘色黄昏)
 * - 19:30 – 05:59 -> 'night' (星夜月光)
 */
export function getSystemTimeOfDay(now: Date = new Date()): TimeOfDay {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (mins >= 6 * 60 && mins < 17 * 60) return 'day';
  if (mins >= 17 * 60 && mins < 19 * 60 + 30) return 'dusk';
  return 'night';
}

export function formatLocalClock(now: Date = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getTimeOfDayMeta(tod: TimeOfDay): { icon: string; label: string } {
  if (tod === 'day') return { icon: '☀️', label: '暖阳白天' };
  if (tod === 'dusk') return { icon: '🌇', label: '橘色黄昏' };
  return { icon: '🌙', label: '星夜月光' };
}
