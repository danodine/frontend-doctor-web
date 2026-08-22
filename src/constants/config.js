// Central platform configuration (S21).
// Single source of truth for the standardized medical specialty list, system
// colors, standardized status colors (S22), and general platform parameters.
// Prefer importing from here instead of hardcoding these values in components.
import { SPECIALTIES } from "./specialties";

// ──────────────────────────────────────────────────────────────────────────
// Standardized medical specialty list (W4 / S21) — legacy flat list of Spanish
// labels, DERIVED from the single source of truth (constants/specialties.js) so
// specialties are added/renamed in exactly one place. Prefer getSpecialtyOptions
// / getSpecialtyLabel from constants/specialties.js in new code.
// ──────────────────────────────────────────────────────────────────────────
export const medicalSpecialties = SPECIALTIES.map((s) => s.es);

// ──────────────────────────────────────────────────────────────────────────
// System / brand colors (S21)
// The recurring palette used across the app. Kept as plain hex/rgba so it can
// back both inline styles and (future) Tailwind theme extension.
// ──────────────────────────────────────────────────────────────────────────
export const SYSTEM_COLORS = {
  primary: "#70C1E3", // brand light-blue
  primaryStrong: "#4390F6",
  textPrimary: "#1C1C1E",
  textSecondary: "#555555",
  border: "#CCCCCC",
  borderSubtle: "#E5E7EB",
  success: "#34B233", // green
  successText: "#15803D",
  danger: "#991B1B", // red
  warning: "#F59E0B", // amber
  white: "#FFFFFF",
};

// ──────────────────────────────────────────────────────────────────────────
// Standardized status colors (S22)
//   🔴 Red   = cancelled
//   🟢 Green = active / confirmed
// Other statuses get sensible distinct colors, but the two above are the
// mandated, standardized pair used everywhere a status is shown (calendar,
// history, video-call lists, etc.).
// ──────────────────────────────────────────────────────────────────────────
export const STATUS_STYLES = {
  // Active / scheduled reservations → GREEN (S10: "Scheduled")
  active: { key: "active", color: "#15803D", bgColor: "rgba(52, 178, 51, 0.15)", label: "Agendada" },
  // An appointment whose time was changed → BLUE (S10: "Rescheduled")
  rescheduled: { key: "rescheduled", color: "#1D4ED8", bgColor: "rgba(37, 99, 235, 0.15)", label: "Reprogramada" },
  // Cancelled (any variant) → RED
  cancelled: { key: "cancelled", color: "#991B1B", bgColor: "rgba(153, 27, 27, 0.15)", label: "Cancelada" },
  // Awaiting patient confirmation → amber (S10: "Pending confirmation")
  pending: { key: "pending", color: "#B45309", bgColor: "rgba(245, 158, 11, 0.20)", label: "Pendiente de confirmación" },
  // Terminal positive state → green (same family as active)
  completed: { key: "completed", color: "#15803D", bgColor: "rgba(52, 178, 51, 0.15)", label: "Completada" },
  // Ongoing → amber
  in_progress: { key: "in_progress", color: "#B45309", bgColor: "rgba(245, 158, 11, 0.20)", label: "En progreso" },
  // No show → orange
  no_show: { key: "no_show", color: "#EA580C", bgColor: "rgba(234, 88, 12, 0.15)", label: "No asistió" },
};

/**
 * Map any raw appointment/reservation status string to its standardized style.
 * Returns { key, color, bgColor, label }. Falls back to the "active" (green)
 * style for unknown/empty statuses, since an existing reservation with no
 * explicit status is an active one.
 */
export function getAppointmentStatusStyle(status, { rescheduled = false } = {}) {
  const s = String(status || "").toLowerCase();

  if (s.includes("cancelled")) return STATUS_STYLES.cancelled;
  if (s === "pending") return STATUS_STYLES.pending;
  if (s === "completed" || s === "completed_by_doctor") return STATUS_STYLES.completed;
  if (s === "in_progress" || s === "started") return STATUS_STYLES.in_progress;
  if (s === "no_show" || s === "no-show") return STATUS_STYLES.no_show;
  // S10: a confirmed appointment that was moved shows "Reprogramada"; an
  // untouched one shows "Agendada". (A reschedule still awaiting the patient's
  // approval is `pending` above, so it correctly reads "Pendiente".)
  if (rescheduled) return STATUS_STYLES.rescheduled;
  return STATUS_STYLES.active;
}

// ──────────────────────────────────────────────────────────────────────────
// General platform parameters (S21)
// ──────────────────────────────────────────────────────────────────────────
export const PLATFORM = {
  // How often the doctor notification unread-count badge is polled.
  notificationPollMs: 90 * 1000,
  // Chat fallback poll interval (socket handles real-time; this is a safety net).
  chatFallbackPollMs: 60 * 1000,
};

// ──────────────────────────────────────────────────────────────────────────
// Legal document URLs — hosted on the public marketing site (heidock-web).
// ⚠️ UPDATE `LEGAL_BASE_URL` to the marketing site's deployed domain. For local
// testing against the marketing site's dev server, set it to "http://localhost:5173".
// ──────────────────────────────────────────────────────────────────────────
const LEGAL_BASE_URL = "https://heilabs.de";
export const LEGAL_URLS = {
  privacy: `${LEGAL_BASE_URL}/privacy`,
  terms: `${LEGAL_BASE_URL}/terms`,
  healthDataConsent: `${LEGAL_BASE_URL}/health-data-consent`,
};
