// src/pages/Dashboard/Documents.jsx
import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  uploadDocument,
  fetchDoctorDocuments,
  deleteDocument,
  requestDocumentReview,
  requestDocumentChange,
} from "../../redux/slices/documentsSlice";
import { getUserType } from "../../utils/tokenStorage";
import { parseUTC } from "../../utils/dateUtils";
import { axiosInstance } from "../../utils/axiosInstance";
import Button from "../../components/ui/Button";
import Toast, { useToast } from "../../components/ui/Toast";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { useTranslation } from "../../hooks/useTranslation";

// The required (id/degree/certificate) and optional (specialty/ruc) single-file
// document types the doctor must provide. "other" is handled separately as a
// multi-file section.
const SINGLE_SLOTS = [
  { type: "id", required: true },
  { type: "degree", required: true },
  { type: "certificate", required: true },
  { type: "specialty", required: false },
  { type: "ruc", required: false },
];
const REQUIRED_TYPES = ["id", "degree", "certificate"];

// `embedded` renders the documents UI as a section inside the doctor profile.
export default function Documents({ embedded = false }) {
  const dispatch = useDispatch();
  const { t, language } = useTranslation();
  const es = language !== "en";
  const d = t.documents || {};
  const c = t.common || {};
  const { toast, showToast, hideToast } = useToast();

  const authUser = useSelector((s) => s.auth.user);
  const userTypeFromState = useSelector((s) => s.auth.userType);
  const [userType, setUserType] = useState(null);

  const {
    documents,
    documentStatus,
    documentReviewNotes,
    loading: documentsLoading,
    error: documentsError,
  } = useSelector((s) => s.documents);
  const requestingReview = useSelector((s) => s.documents.loading.requestReview);
  const docState = documentStatus || "none";
  // Documents can only be changed by the doctor until an admin approves them.
  const canEdit = docState !== "approved";

  const [uploadingType, setUploadingType] = useState(null);
  const [deletingDocumentId, setDeletingDocumentId] = useState(null);
  const [changingDocId, setChangingDocId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const inputRefs = useRef({});
  const changeRefs = useRef({});

  useEffect(() => {
    setUserType(
      userTypeFromState || authUser?.type || getUserType() || localStorage.getItem("userType"),
    );
  }, [userTypeFromState, authUser]);

  useEffect(() => {
    if (userType === "doctor") dispatch(fetchDoctorDocuments());
  }, [dispatch, userType]);

  const labelFor = (type) => {
    const map = es
      ? {
          id: "Cédula",
          degree: "Título Universitario",
          certificate: "Certificado de habilitación profesional",
          specialty: "Título de especialidad",
          ruc: "RUC",
          other: "Otros",
          license: "Licencia",
        }
      : {
          id: "ID card",
          degree: "University degree",
          certificate: "Professional certificate",
          specialty: "Specialty title",
          ruc: "Tax ID (RUC)",
          other: "Other",
          license: "License",
        };
    return d[type] || map[type] || type;
  };

  const docsOfType = (type) => (documents || []).filter((x) => x.documentType === type);
  const otherDocs = docsOfType("other");
  // Legacy 'license' docs, if any, are shown under the "Otros" section too.
  const legacyDocs = docsOfType("license");

  const hasAllRequired = REQUIRED_TYPES.every((tp) => docsOfType(tp).length > 0);

  const handleUpload = async (type, file, { single }) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      showToast(es ? "Solo se permiten archivos PDF." : "Only PDF files are allowed.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast(d.fileTooBig || (es ? "El archivo es muy grande." : "File is too large."), "error");
      return;
    }
    setUploadingType(type);
    try {
      // "Replace" semantics for single slots: drop any existing doc of this type
      // first so a slot always holds exactly one file.
      if (single) {
        for (const ex of docsOfType(type)) {
          try {
            await dispatch(deleteDocument(ex._id)).unwrap();
          } catch {
            /* ignore — upload still proceeds */
          }
        }
      }
      await dispatch(uploadDocument({ file, documentType: type })).unwrap();
      showToast(d.uploadSuccess || (es ? "Documento subido." : "Document uploaded."), "success");
    } catch (err) {
      showToast(err || d.uploadError || (es ? "No se pudo subir." : "Upload failed."), "error");
    } finally {
      setUploadingType(null);
      if (inputRefs.current[type]) inputRefs.current[type].value = "";
    }
  };

  const confirmDelete = (doc) => {
    setConfirmDialog({
      message: d.deleteDocumentConfirm || (es ? "¿Eliminar este documento?" : "Delete this document?"),
      confirmText: d.deleteButton || (es ? "Eliminar" : "Delete"),
      cancelText: c.cancel,
      confirmColor: "#DC2626",
      onConfirm: async () => {
        setDeletingDocumentId(doc._id);
        try {
          await dispatch(deleteDocument(doc._id)).unwrap();
          showToast(d.deleteSuccess || (es ? "Documento eliminado." : "Document deleted."), "success");
        } catch (err) {
          showToast(err || d.deleteError || (es ? "No se pudo eliminar." : "Delete failed."), "error");
        } finally {
          setDeletingDocumentId(null);
        }
      },
    });
  };

  // The file endpoint requires the auth header, so fetch it as a blob (a plain
  // <a> navigation can't send the token) and open the object URL in a new tab.
  // Always available — the doctor can view/download their documents even after
  // an admin has approved them (they just can't edit/delete anymore).
  const handleViewDoc = async (doc) => {
    try {
      const res = await axiosInstance.get(`/doctors/documents/${doc.filename}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast(es ? "No se pudo abrir el documento." : "Could not open the document.", "error");
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const res = await axiosInstance.get(`/doctors/documents/${doc.filename}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.originalName || doc.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast(es ? "No se pudo descargar el documento." : "Could not download the document.", "error");
    }
  };

  // Approved doctor proposes a replacement for one document (admin must review).
  const handleRequestChange = async (doc, file) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      showToast(es ? "Solo se permiten archivos PDF." : "Only PDF files are allowed.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast(d.fileTooBig || (es ? "El archivo es muy grande." : "File is too large."), "error");
      return;
    }
    setChangingDocId(doc._id);
    try {
      await dispatch(requestDocumentChange({ documentId: doc._id, file })).unwrap();
      showToast(es ? "Cambio enviado. Un administrador debe aprobarlo." : "Change submitted. An admin must approve it.", "success");
    } catch (err) {
      showToast(err || (es ? "No se pudo solicitar el cambio." : "Could not request the change."), "error");
    } finally {
      setChangingDocId(null);
      if (changeRefs.current[doc._id]) changeRefs.current[doc._id].value = "";
    }
  };

  const handleViewPending = async (doc) => {
    if (!doc.pendingChange?.filename) return;
    try {
      const res = await axiosInstance.get(`/doctors/documents/${doc.pendingChange.filename}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast(es ? "No se pudo abrir el documento propuesto." : "Could not open the proposed document.", "error");
    }
  };

  const handleRequestReview = async () => {
    try {
      await dispatch(requestDocumentReview()).unwrap();
      showToast(es ? "Solicitud enviada. Un administrador revisará tus documentos." : "Request sent. An admin will review your documents.", "success");
    } catch (err) {
      showToast(err || (es ? "No se pudo solicitar la aprobación." : "Could not request approval."), "error");
    }
  };

  if (!userType || userType !== "doctor") {
    if (embedded) return null;
    return (
      <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
        <div className="rounded-2xl bg-white/90 p-6 shadow-sm">
          <h1 className="text-xl sm:text-2xl font-bold mb-4" style={{ color: "#1C1C1E" }}>{d.title}</h1>
          <p className="text-sm" style={{ color: "#555" }}>{d.doctorsOnly}</p>
        </div>
      </div>
    );
  }

  // A single document row (view/download always; delete before approval; request
  // a change after approval).
  const DocRow = ({ doc }) => (
    <div className="p-3 rounded-xl border" style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate" style={{ color: "#1C1C1E" }}>{doc.originalName}</p>
          <p className="text-xs" style={{ color: "#555" }}>
            {(d.uploaded || (es ? "Subido:" : "Uploaded:")) + " "}
            {parseUTC(doc.uploadedAt).toLocaleDateString(es ? "es-ES" : "en-US", {
              year: "numeric", month: "long", day: "numeric",
            })}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => handleViewDoc(doc)}
            className="text-xs px-3 py-2 rounded-lg bg-blue-100 hover:bg-blue-200 transition-colors"
            style={{ color: "#1C1C1E" }}
          >
            {d.view || (es ? "Ver" : "View")}
          </button>
          <button
            type="button"
            onClick={() => handleDownloadDoc(doc)}
            className="text-xs px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors"
            style={{ color: "#1C1C1E" }}
          >
            {es ? "Descargar" : "Download"}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => confirmDelete(doc)}
              disabled={deletingDocumentId === doc._id}
              className="text-xs px-3 py-2 rounded-lg bg-red-100 hover:bg-red-200 transition-colors disabled:opacity-50"
              style={{ color: "#991b1b" }}
            >
              {deletingDocumentId === doc._id ? (d.deleting || "…") : (d.deleteButton || (es ? "Eliminar" : "Delete"))}
            </button>
          )}
          {/* After approval the doctor can't edit directly — they request a change. */}
          {docState === "approved" && !doc.pendingChange && (
            <>
              <input
                ref={(el) => (changeRefs.current[doc._id] = el)}
                type="file"
                accept="application/pdf"
                style={{ display: "none" }}
                onChange={(e) => handleRequestChange(doc, e.target.files[0])}
              />
              <button
                type="button"
                onClick={() => changeRefs.current[doc._id]?.click()}
                disabled={changingDocId === doc._id}
                className="text-xs px-3 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 transition-colors disabled:opacity-50"
                style={{ color: "#92400E" }}
              >
                {changingDocId === doc._id ? "…" : (es ? "Solicitar cambio" : "Request change")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pending change proposed by the doctor, awaiting admin review. */}
      {doc.pendingChange && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 border" style={{ borderColor: "#FCD34D" }}>
          <span className="text-xs" style={{ color: "#92400E" }}>
            {es ? "Cambio propuesto en revisión" : "Proposed change under review"}
          </span>
          <button
            type="button"
            onClick={() => handleViewPending(doc)}
            className="text-xs px-2 py-1 rounded bg-white hover:bg-gray-100 transition-colors border"
            style={{ borderColor: "#FCD34D", color: "#92400E" }}
          >
            {es ? "Ver propuesto" : "View proposed"}
          </button>
        </div>
      )}

      {/* Reason the last requested change was rejected. */}
      {!doc.pendingChange && doc.changeReviewNote && (
        <p className="mt-2 text-xs" style={{ color: "#991B1B" }}>
          {(es ? "Cambio rechazado: " : "Change rejected: ") + doc.changeReviewNote}
        </p>
      )}
    </div>
  );

  // Hidden file input + trigger button for a given slot type.
  const UploadButton = ({ type, label, single = true }) => (
    <>
      <input
        ref={(el) => (inputRefs.current[type] = el)}
        type="file"
        accept="application/pdf"
        style={{ display: "none" }}
        onChange={(e) => handleUpload(type, e.target.files[0], { single })}
      />
      <button
        type="button"
        onClick={() => inputRefs.current[type]?.click()}
        disabled={uploadingType === type}
        className="text-xs px-3 py-2 rounded-lg font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50"
        style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
      >
        {uploadingType === type ? (d.uploading || "…") : label}
      </button>
    </>
  );

  return (
    <div className={embedded ? "w-full" : "w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide"}>
      {/* Header */}
      <div className={`mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full${embedded ? "" : " sticky top-0 z-10"}`}>
        <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "#1C1C1E" }}>{d.verificationDocuments}</h1>
        <p className="text-sm mt-1" style={{ color: "#555" }}>{d.uploadForVerification}</p>
      </div>

      {/* Account status + rejection reason */}
      {(() => {
        const badge =
          docState === "approved" ? (es ? "Activo" : "Active")
          : docState === "rejected" ? (es ? "Rechazado" : "Rejected")
          : docState === "pending" ? (es ? "En revisión" : "In review")
          : (es ? "Sin enviar" : "Not submitted");
        const message =
          docState === "approved"
            ? es ? "✓ Tu cuenta está activa y visible para los pacientes." : "✓ Your account is active and visible to patients."
          : docState === "pending"
            ? es ? "Tus documentos están en revisión. Aún no eres visible para los pacientes." : "Your documents are under review. You are not visible to patients yet."
          : docState === "rejected"
            ? es ? "Tus documentos fueron rechazados. Corrígelos y vuelve a solicitar aprobación." : "Your documents were rejected. Fix them and request approval again."
            : es ? "Sube tus documentos para verificar tu identidad y activar tu cuenta (ser visible para los pacientes)." : "Upload your documents to verify your identity and activate your account.";
        const bg =
          docState === "approved" ? "rgba(52, 178, 51, 0.1)"
          : docState === "rejected" ? "rgba(153, 27, 27, 0.1)"
          : "rgba(245, 158, 11, 0.1)";
        const badgeClass =
          docState === "approved" ? "bg-green-100 text-green-800"
          : docState === "rejected" ? "bg-red-100 text-red-800"
          : "bg-yellow-100 text-yellow-800";
        return (
          <div className="mb-6 p-4 sm:p-6 rounded-2xl bg-white/90 shadow-sm">
            <div className="p-4 rounded-xl" style={{ backgroundColor: bg }}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>{es ? "Estado de la cuenta" : "Account status"}</span>
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${badgeClass}`}>{badge}</span>
              </div>
              <p className="text-xs" style={{ color: "#555" }}>{message}</p>
              {docState === "rejected" && documentReviewNotes && (
                <div className="mt-3 rounded-lg bg-white/70 p-3 border" style={{ borderColor: "#FCA5A5" }}>
                  <p className="text-xs font-semibold" style={{ color: "#991B1B" }}>{es ? "Motivo del rechazo" : "Rejection reason"}</p>
                  <p className="text-xs mt-1" style={{ color: "#991B1B" }}>{documentReviewNotes}</p>
                </div>
              )}
            </div>

            {/* Request-approval action (after uploading / fixing documents). */}
            {canEdit && docState !== "pending" && (
              <div className="mt-4 flex items-center gap-3 flex-wrap">
                <Button
                  type="button"
                  onClick={handleRequestReview}
                  variant="secondary"
                  disabled={requestingReview || !hasAllRequired}
                >
                  {requestingReview ? (es ? "Enviando…" : "Sending…") : (es ? "Solicitar aprobación" : "Request approval")}
                </Button>
                {!hasAllRequired && (
                  <span className="text-xs" style={{ color: "#991B1B" }}>
                    {es ? "Sube los 3 documentos obligatorios para solicitar aprobación." : "Upload the 3 required documents to request approval."}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {documentsError?.fetch && (
        <div className="mb-4 rounded-lg bg-red-50 p-4 text-sm" style={{ color: "#991b1b" }}>Error: {documentsError.fetch}</div>
      )}
      {documentsLoading?.fetch && (documents || []).length === 0 && (
        <div className="mb-4 text-sm" style={{ color: "#555" }}>{d.loadingDocuments || (es ? "Cargando…" : "Loading…")}</div>
      )}

      {/* Single-file slots (required + optional) */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white/90 shadow-sm space-y-4">
        {SINGLE_SLOTS.map(({ type, required }) => {
          const existing = docsOfType(type);
          const hasDoc = existing.length > 0;
          return (
            <div key={type} className="rounded-xl border p-4" style={{ borderColor: "#E5E7EB" }}>
              <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>{labelFor(type)}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${required ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-600"}`}
                  >
                    {required ? (es ? "Obligatorio" : "Required") : (es ? "Opcional" : "Optional")}
                  </span>
                </div>
                {/* Show upload when the account is still editable (canEdit) OR
                    whenever this slot is empty — an approved doctor can still
                    add an optional document that was never uploaded. Once it
                    exists, the row's "Solicitar cambio" flow takes over. */}
                {(canEdit || !hasDoc) && (
                  <UploadButton
                    type={type}
                    single
                    label={hasDoc ? (es ? "Reemplazar (PDF)" : "Replace (PDF)") : (es ? "Subir PDF" : "Upload PDF")}
                  />
                )}
              </div>
              {hasDoc ? (
                <div className="space-y-2">{existing.map((doc) => <DocRow key={doc._id} doc={doc} />)}</div>
              ) : (
                <p className="text-xs" style={{ color: "#9CA3AF" }}>{es ? "Sin documento" : "No document"}</p>
              )}
            </div>
          );
        })}

        {/* Otros (multiple) */}
        <div className="rounded-xl border p-4" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>{labelFor("other")}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{es ? "Opcional" : "Optional"}</span>
            </div>
            {/* "Otros" are additive optional docs — allow adding even when the
                account is approved (never a replacement of an approved doc). */}
            {(canEdit || otherDocs.length + legacyDocs.length === 0) && (
              <UploadButton type="other" single={false} label={es ? "Agregar otro (PDF)" : "Add another (PDF)"} />
            )}
          </div>
          {otherDocs.length + legacyDocs.length > 0 ? (
            <div className="space-y-2">
              {[...otherDocs, ...legacyDocs].map((doc) => <DocRow key={doc._id} doc={doc} />)}
            </div>
          ) : (
            <p className="text-xs" style={{ color: "#9CA3AF" }}>{es ? "Sin documentos" : "No documents"}</p>
          )}
        </div>
      </div>

      <Toast toast={toast} onClose={hideToast} />
      <ConfirmDialog
        open={!!confirmDialog}
        onClose={() => setConfirmDialog(null)}
        onConfirm={confirmDialog?.onConfirm || (() => {})}
        message={confirmDialog?.message || ""}
        confirmText={confirmDialog?.confirmText || c.confirm}
        cancelText={confirmDialog?.cancelText || c.cancel}
        confirmColor={confirmDialog?.confirmColor || "#DC2626"}
      />
    </div>
  );
}
