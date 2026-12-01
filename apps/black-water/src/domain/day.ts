// The day starts at 4 a.m.: 01:30 on the 3rd still belongs to the 2nd.
export const DAY_BOUNDARY_HOUR = 4;

const pad = (n: number) => String(n).padStart(2, '0');

const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function logicalDay(now: number): string {
  const d = new Date(now);
  d.setHours(d.getHours() - DAY_BOUNDARY_HOUR);
  return ymd(d);
}

export function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + 1));
}

export type ThemeMode = 'auto' | 'morning' | 'night';

export function isNight(now: number, mode: ThemeMode, nightStartHour: number): boolean {
  if (mode !== 'auto') return mode === 'night';
  const h = new Date(now).getHours();
  return h >= nightStartHour || h < DAY_BOUNDARY_HOUR;
}
