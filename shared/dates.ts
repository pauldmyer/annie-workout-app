// Calendar-day helpers (YYYY-MM-DD in the viewer's local time zone). Shared by the app and the API.

export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return localDate(d);
}
/** Next weekday after `iso` (class runs Mon–Fri per the monthly schedule). */
export function nextClassDay(iso: string): string {
  let d = addDays(iso, 1);
  while ([0, 6].includes(new Date(d + 'T12:00:00').getDay())) d = addDays(d, 1);
  return d;
}
export function dayLabel(iso: string, today = localDate()): string {
  const d = new Date(iso + 'T12:00:00');
  const base = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (iso === today) return `Today · ${base}`;
  if (iso === addDays(today, 1)) return `Tomorrow · ${base}`;
  return base;
}
