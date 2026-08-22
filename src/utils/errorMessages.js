// src/utils/errorMessages.js
// Shared helpers for turning backend/network errors into clear, Spanish,
// user-facing messages, and for validating common field formats.

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** @param {*} value @returns {boolean} true if value looks like a valid email address */
export function isValidEmail(value) {
  return typeof value === "string" && EMAIL_REGEX.test(value.trim());
}

export const EMAIL_INVALID_MESSAGE =
  "El formato del correo electrónico no es válido. Debe tener la forma nombre@dominio.com.";

const NETWORK_ERROR_MESSAGE =
  "No se pudo conectar con el servidor. Verifica tu conexión a internet e intenta nuevamente.";
const TIMEOUT_ERROR_MESSAGE =
  "La solicitud tardó demasiado tiempo en responder. Intenta nuevamente.";
const GENERIC_ERROR_MESSAGE = "Ocurrió un error. Por favor, intenta nuevamente.";

// Raw backend/driver text (Mongoose validation, stack traces, etc.) that should
// never be shown to the user as-is — fall back to a friendly message instead.
const LOOKS_TECHNICAL =
  /Path `.+` is required|Cast to \w+ failed|ObjectId|E11000|is not a valid enum value|at \w+\.\w+ \(|\.js:\d+:\d+/i;

/**
 * Turn any axios error into a safe, clear, Spanish message for display to the user.
 * Never surfaces raw "Network Error", Mongoose validation text, or stack traces.
 * @param {*} err - error thrown by axios (or a plain Error)
 * @param {string} [fallback] - message to use when nothing specific/safe is available
 * @returns {string}
 */
export function getUserFacingErrorMessage(err, fallback = GENERIC_ERROR_MESSAGE) {
  if (err?.code === "ECONNABORTED" || /timeout/i.test(err?.message || "")) {
    return TIMEOUT_ERROR_MESSAGE;
  }
  if (err?.code === "ERR_NETWORK" || err?.message === "Network Error" || !err?.response) {
    return NETWORK_ERROR_MESSAGE;
  }

  const data = err.response?.data;
  let message = null;

  if (data?.errors && typeof data.errors === "object") {
    const parts = Object.values(data.errors)
      .map((e) => (typeof e === "string" ? e : e?.message))
      .filter(Boolean);
    if (parts.length && !parts.some((p) => LOOKS_TECHNICAL.test(p))) {
      message = parts.join(". ");
    }
  } else if (typeof data?.message === "string" && data.message.trim()) {
    message = data.message;
  } else if (data?.error) {
    message = typeof data.error === "string" ? data.error : data.error?.message;
  }

  if (message && !LOOKS_TECHNICAL.test(message)) {
    return message;
  }

  return fallback;
}
