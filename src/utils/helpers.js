import { BASE_URL, PROFILE_IMAGE_USE_FULL_URL } from "../../config";

// Language helper
export const setLanguageTo = (code) => {
  // Implementation for language setting
  localStorage.setItem('language', code);
};

/**
 * Build URL for a profile image (GridFS).
 * - Default (relative): returns path like /api/files/profile-photo/xxx. In dev the Vite proxy sends this
 *   to the backend; in production you must proxy /api to the backend so the request stays same-origin.
 * - When VITE_PROFILE_IMAGE_MODE=absolute: returns full URL (BASE_URL + path) for when the API is on a
 *   different domain; the backend must allow cross-origin for that route.
 * @param {string|null|undefined} profileImageUrl - Path from API, e.g. "/api/files/profile-photo/507f1f77bcf86cd799439011"
 * @returns {string|null} URL for <img src>, or null if no photo
 */
export function getProfileImageUrl(profileImageUrl) {
  if (!profileImageUrl || typeof profileImageUrl !== "string") return null;
  const path = profileImageUrl.startsWith("/") ? profileImageUrl : `/${profileImageUrl}`;
  if (PROFILE_IMAGE_USE_FULL_URL) {
    return `${BASE_URL}${path}`;
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return path;
  }
  return `${BASE_URL}${path}`;
}

/**
 * Resolve profile image URL from a user/patient object (API may use top-level or nested fields).
 * @param {object|null|undefined} user - User or patient object from API
 * @returns {string|null} URL for <img src>, or null
 */
export function getProfileImageUrlFromUser(user) {
  if (!user || typeof user !== "object") return null;
  const raw =
    user.profileImageUrl ??
    user.profile?.profileImageUrl ??
    user.profile?.photo ??
    user.photo ??
    user.profileImage ??
    user.avatar ??
    user.image;
  return getProfileImageUrl(raw);
}

// Get initials from a full name (e.g., "John Doe" -> "JD")
export const getInitials = (name) => {
  if (!name || typeof name !== 'string') return 'MD';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'MD';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

/**
 * Normalize time string to 24h "HH:mm" for cross-browser consistency.
 * Accepts both 12-hour (AM/PM) and 24-hour input; always returns HH:mm for the backend.
 * Handles: "16:00", "16:00:00", "4:00 PM", "4:00:00 pm", "12:00 am", "12:00 PM", etc.
 * @param {string} value - Time from input (e.g. "12:00", "12:00 PM", "1:30 am", "14:30:00")
 * @returns {string} "HH:mm" (00:00 to 23:59) or "" if invalid
 */
export function normalizeTimeToHHmm(value) {
  if (value == null || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';

  const upper = trimmed.toUpperCase();
  const hasPM = upper.includes('PM');
  const hasAM = upper.includes('AM');
  const is12h = hasPM || hasAM;

  let hours = 0;
  let minutes = 0;

  if (is12h) {
    // 12h: allow optional seconds before AM/PM (e.g. "2:30:00 PM", "12:00 am")
    const match = trimmed.match(/^(\d{1,2})\s*:\s*(\d{1,2})(?:\s*:\s*\d{1,2})?\s*(AM|PM)$/i);
    if (!match) return '';
    hours = parseInt(match[1], 10);
    minutes = parseInt(match[2], 10);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return '';
    const ampm = (match[3] || '').toUpperCase();
    if (hours === 12 && ampm === 'AM') hours = 0;
    else if (hours !== 12 && ampm === 'PM') hours += 12;
  } else {
    // 24h: allow optional seconds (e.g. "14:30" or "14:30:00")
    const match = trimmed.match(/^(\d{1,2})\s*:\s*(\d{1,2})(?:\s*:\s*\d{1,2})?$/);
    if (!match) return '';
    hours = parseInt(match[1], 10);
    minutes = parseInt(match[2], 10);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return '';
  }

  hours = Math.max(0, Math.min(23, hours));
  minutes = Math.max(0, Math.min(59, minutes));
  const h = String(hours).padStart(2, '0');
  const m = String(minutes).padStart(2, '0');
  return `${h}:${m}`;
}

// --- Password strength (signup / auth) ---------------------------------------

/** User-facing text for password requirements (signup, etc.) */
export const PASSWORD_REQUIREMENTS_TEXT =
  "Mínimo 8 caracteres, al menos un número y un carácter especial (ej. !@#$%&*).";

/**
 * Validate password strength: at least 8 characters, one number, one special character.
 * @param {string} password
 * @returns {{ valid: boolean, message?: string }}
 */
export function validatePasswordStrength(password) {
  if (!password || typeof password !== "string") {
    return { valid: false, message: "La contraseña es requerida." };
  }
  if (password.length < 8) {
    return { valid: false, message: "La contraseña debe tener al menos 8 caracteres." };
  }
  if (!/\d/.test(password)) {
    return { valid: false, message: "La contraseña debe incluir al menos un número." };
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return { valid: false, message: "La contraseña debe incluir al menos un carácter especial (ej. !@#$%&*)." };
  }
  return { valid: true };
}
