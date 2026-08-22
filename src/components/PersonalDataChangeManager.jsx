import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../utils/axiosInstance";

// A verified doctor's request to change identity data (name / birth date /
// gender / national ID). Requires a single supporting PDF (the new ID) and
// admin approval; changes apply only once approved, and the document then
// replaces the doctor's existing 'id' document. Does not affect visibility.
const GENDERS = [
  { value: "Male", es: "Masculino", en: "Male" },
  { value: "Female", es: "Femenino", en: "Female" },
  { value: "Diverse", es: "Diverso", en: "Diverse" },
];

function toDateInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function PersonalDataChangeManager({ language = "es", me = {} }) {
  const es = language !== "en";

  const current = useMemo(
    () => ({
      fullName: me?.fullName ?? "",
      birthDate: toDateInput(me?.birthDate),
      gender: me?.gender ?? "",
      documentId: me?.documentId ?? "",
    }),
    [me?.fullName, me?.birthDate, me?.gender, me?.documentId],
  );

  const [pending, setPending] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState(current.fullName);
  const [birthDate, setBirthDate] = useState(current.birthDate);
  const [gender, setGender] = useState(current.gender);
  const [documentId, setDocumentId] = useState(current.documentId);
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/doctors/me/personal-data-change");
      setPending(data?.data?.request || null);
    } catch {
      setPending(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the form in sync with the doctor's current values when they load.
  useEffect(() => {
    setFullName(current.fullName);
    setBirthDate(current.birthDate);
    setGender(current.gender);
    setDocumentId(current.documentId);
  }, [current]);

  const genderLabel = (code) => {
    const g = GENDERS.find((x) => x.value === code);
    return g ? (es ? g.es : g.en) : code || "";
  };

  const changed =
    fullName.trim() !== current.fullName ||
    birthDate !== current.birthDate ||
    gender !== current.gender ||
    documentId.trim() !== current.documentId;

  const submit = async () => {
    setError("");
    if (!changed) {
      setError(es ? "Modifica al menos un dato para solicitar el cambio." : "Change at least one field.");
      return;
    }
    if (!file) {
      setError(es ? "Adjunta tu documento de identidad (PDF)." : "Attach your ID document (PDF).");
      return;
    }
    if (file.type !== "application/pdf") {
      setError(es ? "El documento debe ser un PDF." : "The document must be a PDF.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("document", file);
      if (fullName.trim()) fd.append("fullName", fullName.trim());
      if (birthDate) fd.append("birthDate", birthDate);
      if (gender) fd.append("gender", gender);
      if (documentId.trim()) fd.append("documentId", documentId.trim());
      await api.post("/doctors/me/personal-data-change", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFile(null);
      await load();
    } catch (e) {
      setError(
        e?.response?.data?.message ||
          (es ? "No se pudo enviar la solicitud." : "Could not send the request."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const cancelRequest = async () => {
    try {
      await api.delete("/doctors/me/personal-data-change");
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || (es ? "No se pudo cancelar." : "Could not cancel."));
    }
  };

  const req = pending?.requested || {};
  const pendingRows = [
    req.fullName ? { label: es ? "Nombre" : "Name", value: req.fullName } : null,
    req.birthDate ? { label: es ? "Fecha de nacimiento" : "Birth date", value: toDateInput(req.birthDate) } : null,
    req.gender ? { label: es ? "Género" : "Gender", value: genderLabel(req.gender) } : null,
    req.documentId ? { label: es ? "Cédula" : "ID number", value: req.documentId } : null,
  ].filter(Boolean);

  const inputStyle = { border: "1px solid #CCCCCC", color: "#1C1C1E" };

  return (
    <div className="mt-2 rounded-lg px-3 py-3" style={{ backgroundColor: "#F9FAFB", border: "1px solid #E5E7EB" }}>
      <p className="mb-1 text-sm font-semibold" style={{ color: "#1C1C1E" }}>
        {es ? "Datos personales" : "Personal data"}
      </p>
      <p className="mb-3 text-xs" style={{ color: "#6B7280" }}>
        {es
          ? "Cambiar tu nombre, fecha de nacimiento, género o cédula requiere adjuntar tu documento de identidad (PDF) y la aprobación de un administrador. No afecta tu visibilidad."
          : "Changing your name, birth date, gender or ID requires attaching your ID document (PDF) and administrator approval. It does not affect your visibility."}
      </p>

      {loading ? (
        <p className="text-xs" style={{ color: "#6B7280" }}>{es ? "Cargando..." : "Loading..."}</p>
      ) : pending ? (
        <div className="rounded-lg px-3 py-3" style={{ backgroundColor: "#FFFBEB", border: "1px solid #FDE68A" }}>
          <p className="mb-2 text-sm font-semibold" style={{ color: "#92400E" }}>
            {es ? "Pendiente de aprobación" : "Pending approval"}
          </p>
          <p className="mb-2 text-xs" style={{ color: "#92400E" }}>
            {es
              ? "Solicitaste cambiar los siguientes datos. Se aplicarán cuando el administrador los apruebe."
              : "You requested changing the following data. They apply once the administrator approves them."}
          </p>
          <div className="space-y-1">
            {pendingRows.map((r) => (
              <div key={r.label} className="flex items-center justify-between text-xs" style={{ color: "#1C1C1E" }}>
                <span style={{ color: "#6B7280" }}>{r.label}</span>
                <span className="font-semibold">{r.value}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={cancelRequest}
            className="mt-3 text-xs font-semibold underline"
            style={{ color: "#B91C1C" }}
          >
            {es ? "Cancelar solicitud" : "Cancel request"}
          </button>
        </div>
      ) : (
        <div className="rounded-lg p-3" style={{ backgroundColor: "#FFFFFF", border: "1px dashed #CBD5E1" }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold" style={{ color: "#374151" }}>{es ? "Nombre completo" : "Full name"}</span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={inputStyle} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold" style={{ color: "#374151" }}>{es ? "Fecha de nacimiento" : "Birth date"}</span>
              <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={inputStyle} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold" style={{ color: "#374151" }}>{es ? "Género" : "Gender"}</span>
              <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={inputStyle}>
                <option value="">{es ? "Seleccionar" : "Select"}</option>
                {GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>{es ? g.es : g.en}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold" style={{ color: "#374151" }}>{es ? "Número de cédula" : "ID number"}</span>
              <input value={documentId} onChange={(e) => setDocumentId(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={inputStyle} />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              {file ? (es ? "Cambiar documento" : "Change document") : (es ? "Documento (PDF) — obligatorio" : "Document (PDF) — required")}
              <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="hidden" />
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
              ? "Si se aprueba, este PDF reemplazará tu documento de cédula actual. Quedará pendiente hasta que un administrador lo apruebe."
              : "If approved, this PDF replaces your current ID document. It stays pending until an admin approves it."}
          </p>

          <button
            type="button"
            onClick={submit}
            disabled={submitting || !changed || !file}
            className="mt-2 w-full rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
          >
            {submitting ? (es ? "Enviando..." : "Sending...") : (es ? "Solicitar cambio" : "Request change")}
          </button>
          {error && <p className="mt-1 text-xs" style={{ color: "#DC2626" }}>{error}</p>}
        </div>
      )}
    </div>
  );
}
