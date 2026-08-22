import { useState } from "react";
import api from "../utils/axiosInstance";
import { LEGAL_URLS } from "../constants/config";

// Blocking re-consent prompt (GDPR Art. 7) for accounts created before consent
// capture, or when a policy version was bumped. Doctor/secretary only need Terms
// + Privacy. Cannot be dismissed — the user must accept to keep using the app.
// `apiBase` is "/doctors" or "/secretaries".
export default function ReConsentModal({ open, apiBase, language = "es", onAccepted }) {
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const es = language !== "en";

  if (!open) return null;

  const submit = async () => {
    if (!terms || !privacy) {
      setError(es ? "Debes aceptar ambos para continuar." : "You must accept both to continue.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.post(`${apiBase}/me/consent/accept`, {
        acceptedTerms: true,
        acceptedPrivacy: true,
      });
      onAccepted();
    } catch (e) {
      setError(e?.response?.data?.message || (es ? "No se pudo guardar." : "Could not save."));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h2 className="mb-2 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          {es ? "Actualización de consentimiento" : "Consent update"}
        </h2>
        <p className="mb-4 text-sm" style={{ color: "#555" }}>
          {es
            ? "Para seguir usando la plataforma, revisa y acepta lo siguiente:"
            : "To keep using the platform, please review and accept:"}
        </p>
        <div className="space-y-3">
          <label className="flex items-start gap-2 text-sm" style={{ color: "#374151" }}>
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5" />
            <span>
              {es ? "Acepto los " : "I accept the "}
              <a href={LEGAL_URLS.terms} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "#2563EB" }}>
                {es ? "Términos del servicio" : "Terms of Service"}
              </a>.
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm" style={{ color: "#374151" }}>
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-0.5" />
            <span>
              {es ? "He leído y acepto la " : "I have read and accept the "}
              <a href={LEGAL_URLS.privacy} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "#2563EB" }}>
                {es ? "Política de privacidad" : "Privacy Policy"}
              </a>.
            </span>
          </label>
        </div>
        {error ? (
          <p className="mt-3 text-sm" style={{ color: "#B91C1C" }}>{error}</p>
        ) : null}
        <button
          type="button"
          onClick={submit}
          disabled={saving || !terms || !privacy}
          className="mt-5 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: "#2563EB" }}
        >
          {saving ? (es ? "Guardando..." : "Saving...") : es ? "Aceptar y continuar" : "Accept and continue"}
        </button>
      </div>
    </div>
  );
}
