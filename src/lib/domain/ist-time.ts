export const CLINIC_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getIstDateKey(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysToIstDate(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const baseUtc = Date.UTC(y, m - 1, d + deltaDays, 0, 0, 0);
  const shifted = new Date(baseUtc);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildIstIso(dateKey: string, hhmm: string): string {
  const [hoursRaw, minutesRaw] = hhmm.split(":");
  const hours = String(Number(hoursRaw ?? 0)).padStart(2, "0");
  const minutes = String(Number(minutesRaw ?? 0)).padStart(2, "0");
  return new Date(`${dateKey}T${hours}:${minutes}:00+05:30`).toISOString();
}

export function addMinutesToIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

export function formatIstTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatIst24Hour(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function getIstMinutesSinceMidnight(iso: string): number {
  const shifted = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

export function formatIstShortDate(isoOrDateKey: string): string {
  const date =
    isoOrDateKey.length === 10
      ? new Date(`${isoOrDateKey}T00:00:00+05:30`)
      : new Date(isoOrDateKey);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatIstWeekdayShort(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00+05:30`);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatIstDayHeader(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
    .format(date)
    .toUpperCase();
}

export function formatRelativeDayLabel(iso: string, now: Date = new Date()): string {
  const targetKey = getIstDateKey(new Date(iso));
  const todayKey = getIstDateKey(now);
  const tomorrowKey = addDaysToIstDate(todayKey, 1);
  if (targetKey === todayKey) return `Today · ${formatIstTime(iso)}`;
  if (targetKey === tomorrowKey) return `Tomorrow · ${formatIstTime(iso)}`;
  return `${formatIstShortDate(targetKey)} · ${formatIstTime(iso)}`;
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (raw.trim().startsWith("+") && digits.length >= 10) return `+${digits}`;
  return raw.trim();
}

export function isValidPhone(raw: string): boolean {
  const normalized = normalizeIndianPhone(raw);
  return /^\+[1-9]\d{9,14}$/.test(normalized);
}
