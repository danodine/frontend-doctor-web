/**
 * Date/time utilities for the web app.
 * Backend stores and sends all datetimes in UTC. This module ensures we:
 * - Parse API date strings as UTC (so display in user's timezone is correct).
 * - Send to API only UTC ISO strings (use date.toISOString() when posting).
 *
 * When displaying: use date-fns format(date, ...) or toLocaleString(); both use
 * the user's local timezone. So: parse with parseUTC() then format as usual.
 */

/**
 * Parse a date value from the API as UTC.
 * Backend sends UTC. ISO strings without "Z" or offset are interpreted by JS as local;
 * we normalize them to UTC so web and mobile stay in sync.
 *
 * @param {string|number|Date|null|undefined} value - API date (ISO string, timestamp, or Date)
 * @returns {Date} Date instance (same instant in UTC)
 */
export function parseUTC(value) {
  if (value == null) return new Date(NaN);
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  const s = String(value).trim();
  if (!s) return new Date(NaN);
  // Already has timezone: Z or ±HH:MM or ±HHMM
  if (/[Zz]$/.test(s) || /[+-]\d{2}:?\d{2}$/.test(s)) return new Date(s);
  // No timezone: backend sends UTC, so treat as UTC
  const withZ = s.endsWith(".") ? `${s}Z` : s.replace(/\s*$/, "Z");
  return new Date(withZ);
}

/**
 * Return an ISO string in UTC for sending to the API.
 * Use this when building payloads (or use date.toISOString() directly).
 *
 * @param {Date} date
 * @returns {string} ISO string in UTC (e.g. "2025-03-04T18:00:00.000Z")
 */
export function toUTCISO(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}
