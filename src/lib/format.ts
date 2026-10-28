const dayTime = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});
const time = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });

export const formatDayTime = (iso: string) => dayTime.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatToday = (d = new Date()) => day.format(d);

export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'az önce';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} sa önce`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} gün önce`;
  return dayTime.format(new Date(iso));
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Bitişi bilinmeyen kesinti kesinmiş gibi gösterilmez. */
export function outageWindow(startsAt: string, endsAt: string | null) {
  const start = new Date(startsAt);
  const startLabel = sameDay(start, new Date()) ? `Bugün ${time.format(start)}` : dayTime.format(start);
  if (!endsAt) return `${startLabel} · bitiş saati bildirilmedi`;
  const end = new Date(endsAt);
  return `${startLabel} – ${sameDay(start, end) ? time.format(end) : dayTime.format(end)} (tahmini)`;
}

export type OutagePhase = 'upcoming' | 'active' | 'ended';

export function outagePhase(startsAt: string, endsAt: string | null, now = Date.now()): OutagePhase {
  if (new Date(startsAt).getTime() > now) return 'upcoming';
  if (endsAt && new Date(endsAt).getTime() <= now) return 'ended';
  return 'active';
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase('tr-TR'))
    .join('');
}

export function firstName(name: string) {
  return name.split(/\s+/)[0] ?? name;
}
