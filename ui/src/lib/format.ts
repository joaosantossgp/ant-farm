/** Dates and times in words, in the time of this computer. */
export const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const two = (value: number) => String(value).padStart(2, "0");

/** "19:17". */
export function formatTime(iso: string): string {
  const at = new Date(iso);
  return `${two(at.getHours())}:${two(at.getMinutes())}`;
}

/** "hoje, 19:17" or "8 dez 2026, 19:17". */
export function formatDateTime(iso: string): string {
  const at = new Date(iso), time = formatTime(iso);
  return at.toDateString() === new Date().toDateString() ? `hoje, ${time}` : `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${time}`;
}

const DAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** When something of the next days happens: "hoje, 19:17", "amanhã, 08:00" or "sábado, 16:00", with the day of the month from a week on. */
export function formatNext(iso: string, now: Date): string {
  const at = new Date(iso), days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  return `${days === 0 ? "hoje" : days === 1 ? "amanhã" : DAYS[at.getDay()]}${days >= 7 ? `, dia ${at.getDate()}` : ""}, ${formatTime(iso)}`;
}

/** "19:17:05". */
export function formatClock(iso: string): string {
  const at = new Date(iso);
  return `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
}
