/**
 * Returns human-readable relative or friendly date in English ('en', default) or German ('de').
 */
export function formatRelativeTime(timestampOrIso, language = 'en') {
  if (!timestampOrIso) return '';
  const date = new Date(timestampOrIso);
  if (isNaN(date.getTime())) return String(timestampOrIso);

  const isDe = language === 'de';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSec < 45) {
    return isDe ? 'gerade eben' : 'just now';
  }
  if (diffMin < 60) {
    if (isDe) {
      return diffMin === 1 ? 'vor 1 Minute' : `vor ${diffMin} Minuten`;
    }
    return diffMin === 1 ? '1 min ago' : `${diffMin} mins ago`;
  }
  if (diffHours < 24) {
    if (isDe) {
      return diffHours === 1 ? 'vor 1 Stunde' : `vor ${diffHours} Stunden`;
    }
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
  }

  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  if (diffDays === 1) {
    return isDe ? `gestern, ${hours}:${minutes}` : `yesterday, ${hours}:${minutes}`;
  }
  if (diffDays < 7) {
    return isDe ? `vor ${diffDays} Tagen` : `${diffDays} days ago`;
  }

  const monthsDe = [
    'Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni',
    'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.',
  ];
  const monthsEn = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const day = date.getDate();
  const month = (isDe ? monthsDe : monthsEn)[date.getMonth()];

  if (date.getFullYear() === now.getFullYear()) {
    return isDe
      ? `${day}. ${month}, ${hours}:${minutes}`
      : `${month} ${day}, ${hours}:${minutes}`;
  }

  return isDe
    ? `${day}. ${month} ${date.getFullYear()}`
    : `${month} ${day}, ${date.getFullYear()}`;
}
