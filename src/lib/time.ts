const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });

export function formatTime(ms: number): string {
  return timeFmt.format(ms);
}

export function formatDateTime(iso: string | number): string {
  return dateTimeFmt.format(typeof iso === 'number' ? iso : Date.parse(iso));
}

export function formatDay(ms: number): string {
  return dayFmt.format(ms);
}
