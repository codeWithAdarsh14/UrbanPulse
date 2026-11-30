/**
 * UrbanPulse Formatting Utilities
 */

/**
 * Formats a timestamp into a compact relative string (e.g., "just now", "5m ago", "2d ago").
 * Falls back to `'recently'` when the input is missing or unparseable.
 *
 * @param {string|number|Date} dateInput
 * @returns {string}
 */
export function formatTimeAgo(dateInput) {
  if (!dateInput) return 'recently';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'recently';

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/**
 * Formats a date into a short localized label (e.g., "Nov 30, 2026"), or `'—'` if invalid.
 *
 * @param {string|number|Date} dateInput
 * @returns {string}
 */
export function formatDate(dateInput) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Formats an event start/end timestamp with weekday, date, and time, or `'Date TBA'` if invalid.
 *
 * @param {string|number|Date} dateInput
 * @returns {string}
 */
export function formatEventDateTime(dateInput) {
  if (!dateInput) return 'Date TBA';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'Date TBA';
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Truncates text to `length` characters and appends an ellipsis if shortened.
 *
 * @param {string} text
 * @param {number} [length=120]
 * @returns {string}
 */
export function truncate(text, length = 120) {
  if (!text) return '';
  return text.length > length ? text.substring(0, length) + '...' : text;
}
