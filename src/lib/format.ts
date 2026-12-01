import { getT } from './i18n';
import type { Outage } from './types';

// Biçimlendiriciler dil başına bir kez kurulur; çağrıldıkları anda seçili dili kullanırlar.
const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(kind: 'dayTime' | 'time' | 'day') {
  const locale = getT().locale;
  const key = `${locale}:${kind}`;
  let f = cache.get(key);
  if (!f) {
    const opts: Intl.DateTimeFormatOptions =
      kind === 'dayTime'
        ? { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false }
        : kind === 'time'
          ? { hour: '2-digit', minute: '2-digit', hour12: false }
          : { weekday: 'long', day: 'numeric', month: 'long' };
    f = new Intl.DateTimeFormat(locale, opts);
    cache.set(key, f);
  }
  return f;
}

export const formatDayTime = (iso: string) => fmt('dayTime').format(new Date(iso));
export const formatTime = (iso: string) => fmt('time').format(new Date(iso));
export const formatToday = (d = new Date()) => fmt('day').format(d);

export function timeAgo(iso: string, now = Date.now()) {
  const t = getT().time;
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return t.justNow;
  const m = Math.round(s / 60);
  if (m < 60) return t.minutesAgo(m);
  const h = Math.round(m / 60);
  if (h < 24) return t.hoursAgo(h);
  const d = Math.round(h / 24);
  if (d < 7) return t.daysAgo(d);
  return formatDayTime(iso);
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

type OutageTimes = Pick<Outage, 'startsAt' | 'endsAt' | 'closedAt'>;

/** Bitişi bilinmeyen kesinti kesinmiş gibi gösterilmez; kapatılmış kesintide gerçekleşen bitiş gösterilir. */
export function outageWindow({ startsAt, endsAt, closedAt }: OutageTimes) {
  const t = getT().time;
  const start = new Date(startsAt);
  const startLabel = sameDay(start, new Date()) ? `${t.today} ${formatTime(startsAt)}` : formatDayTime(startsAt);
  const endIso = closedAt ?? endsAt;
  if (!endIso) return `${startLabel} · ${t.noEnd}`;
  const endLabel = sameDay(start, new Date(endIso)) ? formatTime(endIso) : formatDayTime(endIso);
  return closedAt ? `${startLabel} – ${endLabel}` : `${startLabel} – ${endLabel} (${t.estimated})`;
}

export type OutagePhase = 'upcoming' | 'active' | 'ended';

export function outagePhase({ startsAt, endsAt, closedAt }: OutageTimes, now = Date.now()): OutagePhase {
  if (closedAt && new Date(closedAt).getTime() <= now) return 'ended';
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
