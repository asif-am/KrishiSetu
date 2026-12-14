/**
 * Dynamic localized relative time formatter for Kisan Choupal
 * Accurately calculates elapsed time from ISO 8601 timestamps.
 * Bilingual: Hindi (hi-IN) and English (en-IN)
 */

export function formatRelativeTime(
  isoDateString: string | undefined | null,
  language: string = 'en'
): string {
  const isHindi = language === 'hi';

  if (!isoDateString) {
    return isHindi ? 'अभी-अभी' : 'Just now';
  }

  const timestamp = new Date(isoDateString).getTime();
  if (isNaN(timestamp)) {
    return isHindi ? 'हाल ही में' : 'Recently';
  }

  const now = Date.now();
  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));

  // Less than 1 minute
  if (diffSeconds < 60) {
    return isHindi ? 'अभी-अभी' : 'Just now';
  }

  // Less than 1 hour
  const minutes = Math.floor(diffSeconds / 60);
  if (diffSeconds < 3600) {
    return isHindi ? `${minutes} मिनट पहले` : `${minutes}m ago`;
  }

  // Less than 24 hours
  const hours = Math.floor(diffSeconds / 3600);
  if (diffSeconds < 86400) {
    return isHindi ? `${hours} घंटे पहले` : `${hours}h ago`;
  }

  // Less than 7 days
  const days = Math.floor(diffSeconds / 86400);
  if (diffSeconds < 604800) {
    return isHindi ? `${days} दिन पहले` : `${days}d ago`;
  }

  // Formatted date for older posts
  const date = new Date(timestamp);
  try {
    const locale = isHindi ? 'hi-IN' : 'en-IN';
    return date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    });
  } catch {
    return `${days}d ago`;
  }
}
