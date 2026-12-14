/** Quiet hours: no non-urgent push between 22:00 and 07:00 server time. */
export function isQuietHour(now: Date = new Date()): boolean {
  const h = now.getHours();
  return h >= 22 || h < 7;
}
