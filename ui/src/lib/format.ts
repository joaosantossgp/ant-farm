/** Dates and times in words, in the time of this computer. */
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const two = (value: number) => String(value).padStart(2, "0");

/** "hoje, 19:17" or "8 dez 2026, 19:17". */
export function formatDateTime(iso: string): string {
  const at = new Date(iso), time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  return at.toDateString() === new Date().toDateString() ? `hoje, ${time}` : `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${time}`;
}

/** "19:17:05". */
export function formatClock(iso: string): string {
  const at = new Date(iso);
  return `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
}
