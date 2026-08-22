import { useEffect, useState, useCallback } from "react";
import api from "../utils/axiosInstance";

// Self-contained sub-specialty management for the doctor profile. Each addition
// requires a supporting PDF and admin approval; only APPROVED names appear in
// the doctor's public list (patients/search read doctor.subSpecialties). Actions
// persist immediately via the API (independent of the profile "Guardar" button).
export default function SubSpecialtyManager({ language = "es" }) {
  const es = language !== "en";
  const [approved, setApproved] = useState([]);
  const [requests, setRequests] = useState([]); // pending + rejected
  const [name, setName] = useState("");
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/doctors/me/subspecialties");
      setApproved(data?.data?.approved || []);
      setRequests(data?.data?.requests || []);
    } catch {
      setApproved([]);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = requests.filter((r) => r.status === "pending");
  const rejected = requests.filter((r) => r.status === "rejected");

  const submit = async () => {
    setError("");
    const trimmed = name.trim();
    if (!trimmed) {
      setError(es ? "Escribe el nombre de la subespecialidad." : "Enter the sub-specialty name.");
      return;
    }
    if (!file) {
      setError(es ? "Adjunta el documento (PDF) que la acredita." : "Attach the proving document (PDF).");
      return;
    }
    if (file.type !== "application/pdf") {
      setError(es ? "El documento debe ser un PDF." : "The document must be a PDF.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("name", trimmed);
      fd.append("document", file);
      await api.post("/doctors/me/subspecialty", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setName("");
      setFile(null);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || (es ? "No se pudo enviar." : "Could not submit."));
    } finally {
      setSubmitting(false);
    }
  };

  const cancelRequest = async (id) => {
    try {
      await api.delete(`/doctors/me/subspecialties/requests/${id}`);
      await load();
    } catch {
      /* ignore — list reload will reflect real state */
    }
  };

  const removeApproved = async (n) => {
    try {
      await api.delete("/doctors/me/subspecialties", { data: { name: n } });
      await load();
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="mt-2 rounded-lg px-3 py-3" style={{ backgroundColor: "#F9FAFB", border: "1px solid #E5E7EB" }}>
      <p className="mb-1 text-sm font-semibold" style={{ color: "#1C1C1E" }}>
        {es ? "Subespecialidades" : "Sub-specialties"}
      </p>
      <p className="mb-3 text-xs" style={{ color: "#6B7280" }}>
        {es
          ? "Cada subespecialidad requiere un documento (PDF) que la acredite y la aprobación de un administrador. Solo las aprobadas son visibles para los pacientes."
          : "Each sub-specialty needs a supporting document (PDF) and admin approval. Only approved ones are visible to patients."}
      </p>

      {loading ? (
        <p className="text-xs" style={{ color: "#6B7280" }}>{es ? "Cargando..." : "Loading..."}</p>
      ) : (
        <>
          {/* Approved — visible to patients */}
          {approved.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {approved.map((n) => (
                <span
                  key={n}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
                  style={{ backgroundColor: "#DCFCE7", color: "#166534" }}
                >
                  {n}
                  <button
                    type="button"
                    onClick={() => removeApproved(n)}
                    className="ml-0.5 leading-none"
                    style={{ color: "#166534" }}
                    aria-label={es ? "Quitar" : "Remove"}
                    title={es ? "Quitar" : "Remove"}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Pending — awaiting admin approval */}
          {pending.map((r) => (
            <div key={r._id} className="mb-2 flex items-center justify-between gap-2 rounded-lg px-3 py-2" style={{ backgroundColor: "#FFFBEB", border: "1px solid #FDE68A" }}>
              <span className="text-xs" style={{ color: "#92400E" }}>
                <strong>{r.name}</strong> —{" "}
                {es
                  ? "pendiente de aprobación por un administrador"
                  : "pending approval by an administrator"}
              </span>
              <button
                type="button"
                onClick={() => cancelRequest(r._id)}
                className="text-xs font-semibold underline"
                style={{ color: "#92400E" }}
              >
                {es ? "Cancelar" : "Cancel"}
              </button>
            </div>
          ))}

          {/* Rejected — informational */}
          {rejected.map((r) => (
            <div key={r._id} className="mb-2 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B" }}>
              <strong>{r.name}</strong> — {es ? "rechazada" : "rejected"}
              {r.reviewNote ? `: ${r.reviewNote}` : ""}
            </div>
          ))}

          {approved.length === 0 && pending.length === 0 && rejected.length === 0 && (
            <p className="mb-2 text-xs" style={{ color: "#6B7280" }}>
              {es ? "Aún no has agregado subespecialidades." : "You haven't added any sub-specialties yet."}
            </p>
          )}

          {/* Add ONE sub-specialty: its name and its document go together here.
              The button is disabled until BOTH a name and a PDF are provided, so
              a sub-specialty can never be added without its supporting document. */}
          <div className="mt-3 rounded-lg p-3" style={{ backgroundColor: "#FFFFFF", border: "1px dashed #CBD5E1" }}>
            <p className="mb-2 text-xs font-semibold" style={{ color: "#374151" }}>
              {es ? "Agregar subespecialidad" : "Add a sub-specialty"}
            </p>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mb-2 w-full rounded-lg px-3 py-2 text-sm outline-none"
              style={{ border: "1px solid #CCCCCC", color: "#1C1C1E" }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <label
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
                style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                {file
                  ? (es ? "Cambiar documento" : "Change document")
                  : (es ? "Documento (PDF) — obligatorio" : "Document (PDF) — required")}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              {file && (
                <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: "#166534" }}>
                  <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {file.name}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[11px]" style={{ color: "#6B7280" }}>
              {es
                ? "Debes adjuntar un documento (PDF) para poder agregarla. Quedará pendiente hasta que un administrador la apruebe."
                : "You must attach a document (PDF) to add it. It stays pending until an admin approves it."}
            </p>
            <button
              type="button"
              onClick={submit}
              disabled={submitting || !name.trim() || !file}
              className="mt-2 w-full rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
            >
              {submitting ? (es ? "Enviando..." : "Sending...") : (es ? "Agregar subespecialidad" : "Add sub-specialty")}
            </button>
            {error && (
              <p className="mt-1 text-xs" style={{ color: "#DC2626" }}>{error}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
