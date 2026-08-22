// src/pages/admin/AdminDashboard.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  verifyDoctor,
  verifyDoctorDocuments,
  adminDeleteDoctorDocument,
  adminReplaceDoctorDocument,
  reviewDocumentChange,
  clearSelectedDoctor,
  fetchAdminMe,
  logoutAdmin,
  fetchDashboardStats,
  fetchDoctorsList,
  fetchPatientsList,
  blockDoctor,
  unblockDoctor,
  enableDoctorVideoCalls,
  disableDoctorVideoCalls,
  blockPatient,
  unblockPatient,
  clearSelectedPatient,
  fetchDoctorDetail,
  fetchPatientDetail,
  fetchDoctorAppointmentStats,
  fetchPatientAppointmentStats,
  fetchNewUsersStats,
  updateDoctorAdmin,
  deleteDoctorAdmin,
  resendDoctorVerification,
  fetchAppConfig,
  setAppConfig,
  deleteAppConfig,
  fetchSpecialtyChangeRequests,
  approveSpecialtyChangeRequest,
  rejectSpecialtyChangeRequest,
  fetchPersonalDataChangeRequests,
  approvePersonalDataChangeRequest,
  rejectPersonalDataChangeRequest,
  fetchSubSpecialtyRequests,
  approveSubSpecialtyRequest,
  rejectSubSpecialtyRequest,
  fetchAccountClosures,
  fetchAccountClosuresStats,
} from "../../redux/slices/adminSlice";
import { getSpecialtyLabel, getSpecialtyOptions, SPECIALTY_CODES } from "../../constants/specialties";
import { getAdminToken } from "../../utils/tokenStorage";
import { axiosInstance } from "../../utils/axiosInstance";
import Toast, { useToast } from "../../components/ui/Toast";
import Button from "../../components/ui/Button";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import ChartCard from "../../components/charts/ChartCard";
import BarChart from "../../components/charts/BarChart";

const STAT_TILES = [
  { key: "totalDoctors", label: "Doctores registrados" },
  { key: "totalPatients", label: "Pacientes registrados" },
  { key: "totalAppointments", label: "Citas creadas" },
  { key: "blockedUsers", label: "Usuarios bloqueados" },
  { key: "pendingReports", label: "Reportes pendientes" },
  { key: "doctorsPendingApproval", label: "Doctores por aprobar" },
];

// Things that require the admin's attention for a given doctor. Returns a list
// of human-readable reasons; an empty list means nothing is pending.
function getDoctorPendingReasons(doctor, pendingSpecialtyDoctorIds) {
  const reasons = [];
  if (doctor?.verificationStatus === "pending") reasons.push("Acceso por aprobar");
  if (doctor?.documentStatus === "pending") reasons.push("Documentos por revisar");
  if (pendingSpecialtyDoctorIds?.has(doctor?._id)) reasons.push("Cambio de especialidad solicitado");
  return reasons;
}

// Documents a doctor MUST provide before an admin can make them visible.
const REQUIRED_DOC_TYPES = [
  { type: "id", label: "Cédula" },
  { type: "degree", label: "Título Universitario" },
  { type: "certificate", label: "Certificado de habilitación" },
];

const TABS = [
  { key: "doctors", label: "Doctores" },
  { key: "patients", label: "Pacientes" },
  { key: "specialty", label: "Especialidad" },
  { key: "personal-data", label: "Datos personales" },
  { key: "subspecialty", label: "Subespecialidad" },
  { key: "closures", label: "Cuentas cerradas" },
  { key: "config", label: "Configuración" },
  { key: "statistics", label: "Estadísticas" },
];

// Stable reason codes → Spanish labels (admin panel is Spanish-only).
const CLOSURE_REASON_LABELS = {
  no_longer_needed: "Ya no lo necesito",
  not_satisfied: "No satisfecho con el servicio",
  privacy: "Preocupaciones de privacidad",
  created_by_mistake: "Cuenta creada por error",
  other: "Otro",
  unspecified: "Sin especificar",
};

const CLOSURE_TYPE_LABELS = {
  doctor: "Médico",
  patient: "Paciente",
  secretary: "Secretaria",
};

function formatClosureDate(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("es", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

// #6: one editable row in the app-config list. Top-level so its inputs keep
// focus across parent re-renders.
function ConfigRow({ entry, onSave, onDelete }) {
  const initialValue =
    entry.value !== null && typeof entry.value === "object"
      ? JSON.stringify(entry.value)
      : String(entry.value ?? "");
  const [value, setValue] = useState(initialValue);
  const [description, setDescription] = useState(entry.description || "");
  const [isPublic, setIsPublic] = useState(!!entry.isPublic);

  return (
    <li className="rounded-xl border p-4" style={{ borderColor: "#E5E7EB" }}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <code className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>
          {entry.key}
        </code>
        {entry.isPublic && (
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs" style={{ color: "#1C1C1E" }}>
            público
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          className="rounded-lg border px-3 py-2 text-sm"
          style={{ borderColor: "#E5E7EB" }}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Valor"
        />
        <input
          className="rounded-lg border px-3 py-2 text-sm"
          style={{ borderColor: "#E5E7EB" }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descripción"
        />
      </div>
      <div className="mt-2 flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm" style={{ color: "#555" }}>
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
          />
          Público
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onDelete(entry.key)}
            className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-gray-50"
            style={{ borderColor: "#E5E7EB", color: "#DC2626" }}
          >
            Eliminar
          </button>
          <button
            type="button"
            onClick={() => onSave(entry.key, value, description, isPublic)}
            className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:opacity-90"
            style={{ backgroundColor: "#70C1E3" }}
          >
            Guardar
          </button>
        </div>
      </div>
    </li>
  );
}

const GRANULARITIES = [
  { key: "month", label: "Mes" },
  { key: "quarter", label: "Trimestre" },
  { key: "year", label: "Año" },
];

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return "—";
  }
}

function InfoRow({ label, value }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span style={{ color: "#555" }}>{label}</span>
      <span className="text-right" style={{ color: "#1C1C1E" }}>{value}</span>
    </div>
  );
}

function ListRow({ label, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="py-1 text-sm">
      <span style={{ color: "#555" }}>{label}: </span>
      <span style={{ color: "#1C1C1E" }}>{items.join(", ")}</span>
    </div>
  );
}

function AppointmentStatsRow({ stats, loading }) {
  if (loading) {
    return (
      <div className="text-center py-3 text-sm mb-4" style={{ color: "#555" }}>
        Cargando estadísticas...
      </div>
    );
  }
  if (!stats) return null;
  const tiles = [
    { label: "Total", value: stats.total },
    { label: "Canceladas", value: stats.cancelled },
    { label: "Completadas", value: stats.completed },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 mb-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl p-2 text-center" style={{ backgroundColor: "rgba(112, 193, 227, 0.1)" }}>
          <p className="text-lg font-bold" style={{ color: "#1C1C1E" }}>{t.value ?? 0}</p>
          <p className="text-xs" style={{ color: "#555" }}>{t.label}</p>
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { toast, showToast, hideToast } = useToast();

  const {
    admin,
    selectedDoctor,
    selectedDoctorStats,
    selectedPatient,
    selectedPatientStats,
    stats,
    doctorsList,
    patientsList,
    newDoctorsStats,
    newPatientsStats,
    loading,
    error,
  } = useSelector((state) => state.admin);

  const [activeTab, setActiveTab] = useState("doctors");
  const [statsGranularity, setStatsGranularity] = useState("month");

  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [verifyAction, setVerifyAction] = useState(null);
  const [verifyNotes, setVerifyNotes] = useState("");

  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorStatus, setDoctorStatus] = useState("");
  const [doctorPage, setDoctorPage] = useState(1);

  const [patientSearch, setPatientSearch] = useState("");
  const [patientPage, setPatientPage] = useState(1);

  const [showBlockDialog, setShowBlockDialog] = useState(false);
  const [blockTarget, setBlockTarget] = useState(null); // { type: 'doctor'|'patient', id, name }
  const [blockReason, setBlockReason] = useState("");

  // Admin-initiated permanent deletion of a doctor account.
  const [showDeleteDoctorDialog, setShowDeleteDoctorDialog] = useState(false);
  const [deleteDoctorTarget, setDeleteDoctorTarget] = useState(null); // { id, name }
  const [deleteDoctorReason, setDeleteDoctorReason] = useState("");
  const [deleteDoctorPassword, setDeleteDoctorPassword] = useState("");
  const [deleteDoctorError, setDeleteDoctorError] = useState("");

  // #6: app config
  const appConfig = useSelector((s) => s.admin.appConfig);
  const appConfigLoading = useSelector((s) => s.admin.loading.appConfig);
  const [newConfig, setNewConfig] = useState({ key: "", value: "", description: "", isPublic: false });
  const specialtyChangeRequests = useSelector((s) => s.admin.specialtyChangeRequests);
  const specialtyLoading = useSelector((s) => s.admin.loading.specialtyChangeRequests);
  const subSpecialtyRequests = useSelector((s) => s.admin.subSpecialtyRequests);
  const subSpecialtyLoading = useSelector((s) => s.admin.loading.subSpecialtyRequests);
  const personalDataChangeRequests = useSelector((s) => s.admin.personalDataChangeRequests);
  const personalDataLoading = useSelector((s) => s.admin.loading.personalDataChangeRequests);

  // Doctors that currently have a pending specialty-change request, so the list
  // can flag them with the same "needs attention" dot.
  const pendingSpecialtyDoctorIds = useMemo(
    () =>
      new Set(
        (specialtyChangeRequests || [])
          .map((r) => r.doctor?._id)
          .filter(Boolean),
      ),
    [specialtyChangeRequests],
  );

  // Count of items awaiting the admin per tab, for the red badge on each tab.
  const tabPendingCount = (key) => {
    if (key === "doctors")
      return (stats?.doctorsPendingApproval || 0) + (stats?.doctorsDocumentsPending || 0);
    if (key === "specialty") return specialtyChangeRequests?.length || 0;
    if (key === "subspecialty") return subSpecialtyRequests?.length || 0;
    return 0;
  };

  // Required-document coverage for the currently-open doctor. Approval is blocked
  // until every mandatory document is present.
  const selectedDocTypesPresent = new Set(
    (selectedDoctor?.documents || []).map((d) => d.documentType),
  );
  const missingRequiredDocs = REQUIRED_DOC_TYPES.filter(
    (r) => !selectedDocTypesPresent.has(r.type),
  );

  // Account closures
  const accountClosures = useSelector((s) => s.admin.accountClosures);
  const accountClosuresStats = useSelector((s) => s.admin.accountClosuresStats);
  const closuresLoading = useSelector((s) => s.admin.loading.accountClosures);
  const [closurePage, setClosurePage] = useState(1);
  const [closureType, setClosureType] = useState("");
  const [closureReason, setClosureReason] = useState("");

  useEffect(() => {
    const token = getAdminToken();

    if (!token) {
      navigate("/admin/login", { replace: true });
      return;
    }

    if (!admin) {
      dispatch(fetchAdminMe());
    }
    dispatch(fetchDashboardStats());
  }, [dispatch, admin, navigate]);

  useEffect(() => {
    if (activeTab !== "doctors") return;
    if (!getAdminToken()) return;
    dispatch(fetchDoctorsList({ page: doctorPage, q: doctorSearch, status: doctorStatus }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, activeTab, doctorPage, doctorStatus]);

  useEffect(() => {
    if (activeTab !== "patients") return;
    if (!getAdminToken()) return;
    dispatch(fetchPatientsList({ page: patientPage, q: patientSearch }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, activeTab, patientPage]);

  useEffect(() => {
    if (activeTab !== "statistics") return;
    if (!getAdminToken()) return;
    dispatch(fetchNewUsersStats({ type: "doctors", granularity: statsGranularity }));
    dispatch(fetchNewUsersStats({ type: "patients", granularity: statsGranularity }));
  }, [dispatch, activeTab, statsGranularity]);

  useEffect(() => {
    if (activeTab !== "config") return;
    dispatch(fetchAppConfig());
  }, [dispatch, activeTab]);

  useEffect(() => {
    if (activeTab !== "specialty") return;
    if (!getAdminToken()) return;
    dispatch(fetchSpecialtyChangeRequests());
  }, [dispatch, activeTab]);

  useEffect(() => {
    if (activeTab !== "subspecialty") return;
    if (!getAdminToken()) return;
    dispatch(fetchSubSpecialtyRequests());
  }, [dispatch, activeTab]);

  useEffect(() => {
    if (activeTab !== "personal-data") return;
    if (!getAdminToken()) return;
    dispatch(fetchPersonalDataChangeRequests());
  }, [dispatch, activeTab]);

  useEffect(() => {
    if (activeTab !== "closures") return;
    if (!getAdminToken()) return;
    dispatch(fetchAccountClosuresStats());
  }, [dispatch, activeTab]);

  useEffect(() => {
    if (activeTab !== "closures") return;
    if (!getAdminToken()) return;
    dispatch(
      fetchAccountClosures({
        page: closurePage,
        type: closureType,
        reason: closureReason,
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, activeTab, closurePage, closureType, closureReason]);

  const handleApproveSpecialty = async (req) => {
    try {
      await dispatch(approveSpecialtyChangeRequest(req._id)).unwrap();
      showToast("Cambio de especialidad aprobado.", "success");
    } catch (err) {
      showToast(typeof err === "string" ? err : "No se pudo aprobar.", "error");
    }
  };

  const handleApprovePersonalData = async (req) => {
    try {
      await dispatch(approvePersonalDataChangeRequest(req._id)).unwrap();
      showToast("Cambio de datos aprobado.", "success");
    } catch (err) {
      showToast(typeof err === "string" ? err : "No se pudo aprobar.", "error");
    }
  };

  const handleRejectPersonalData = async (req) => {
    const reviewNote = (typeof window !== "undefined"
      ? window.prompt("Motivo del rechazo (opcional):", "")
      : "") || undefined;
    try {
      await dispatch(rejectPersonalDataChangeRequest({ id: req._id, reviewNote })).unwrap();
      showToast("Solicitud rechazada.", "success");
    } catch (err) {
      showToast(typeof err === "string" ? err : "No se pudo rechazar.", "error");
    }
  };

  // Approve a sub-specialty. The prompt lets the admin EDIT the name before
  // approving ("modificar la subespecialidad").
  const handleApproveSubSpecialty = async (req) => {
    const edited =
      typeof window !== "undefined"
        ? window.prompt("Aprobar subespecialidad (puedes editar el nombre):", req.name || "")
        : req.name;
    if (edited === null) return; // admin cancelled
    const name = edited.trim();
    if (!name) {
      showToast("El nombre no puede estar vacío.", "error");
      return;
    }
    try {
      await dispatch(approveSubSpecialtyRequest({ id: req._id, name })).unwrap();
      showToast("Subespecialidad aprobada.", "success");
    } catch (err) {
      showToast(typeof err === "string" ? err : "No se pudo aprobar.", "error");
    }
  };

  const handleRejectSubSpecialty = async (req) => {
    const reviewNote = (typeof window !== "undefined"
      ? window.prompt("Motivo del rechazo (opcional):", "")
      : "") || undefined;
    try {
      await dispatch(rejectSubSpecialtyRequest({ id: req._id, reviewNote })).unwrap();
      showToast("Solicitud rechazada.", "success");
    } catch (err) {
      showToast(typeof err === "string" ? err : "No se pudo rechazar.", "error");
    }
  };

  const handleRejectSpecialty = async (req) => {
    const reviewNote = (typeof window !== "undefined"
      ? window.prompt("Motivo del rechazo (opcional):", "")
      : "") || undefined;
    try {
      await dispatch(rejectSpecialtyChangeRequest({ id: req._id, reviewNote })).unwrap();
      showToast("Solicitud rechazada.", "success");
    } catch (err) {
      showToast(typeof err === "string" ? err : "No se pudo rechazar.", "error");
    }
  };

  const handleSaveConfig = async (key, value, description, isPublic) => {
    const result = await dispatch(setAppConfig({ key, value, description, isPublic }));
    if (setAppConfig.fulfilled.match(result)) {
      showToast("Configuración guardada", "success");
    } else {
      showToast(result.payload || "No se pudo guardar", "error");
    }
  };

  const handleAddConfig = async () => {
    const key = newConfig.key.trim();
    if (!key) {
      showToast("Ingresa una clave", "error");
      return;
    }
    await handleSaveConfig(key, newConfig.value, newConfig.description, newConfig.isPublic);
    setNewConfig({ key: "", value: "", description: "", isPublic: false });
  };

  const handleDeleteConfig = async (key) => {
    await dispatch(deleteAppConfig(key));
  };

  const runDoctorSearch = () => {
    setDoctorPage(1);
    dispatch(fetchDoctorsList({ page: 1, q: doctorSearch, status: doctorStatus }));
  };

  const runPatientSearch = () => {
    setPatientPage(1);
    dispatch(fetchPatientsList({ page: 1, q: patientSearch }));
  };

  const handleViewDoctor = async (doctorId) => {
    dispatch(clearSelectedPatient());
    try {
      await dispatch(fetchDoctorDetail(doctorId)).unwrap();
      dispatch(fetchDoctorAppointmentStats(doctorId));
    } catch (err) {
      showToast(err || "Error al cargar información del doctor", "error");
    }
  };

  const handleViewPatient = async (patientId) => {
    dispatch(clearSelectedDoctor());
    try {
      await dispatch(fetchPatientDetail(patientId)).unwrap();
      dispatch(fetchPatientAppointmentStats(patientId));
    } catch (err) {
      showToast(err || "Error al cargar información del paciente", "error");
    }
  };

  const handleVerify = (action) => {
    setVerifyAction(action);
    setVerifyNotes("");
    setShowVerifyDialog(true);
  };

  const confirmVerify = async () => {
    if (!selectedDoctor || !verifyAction) return;

    try {
      await dispatch(
        verifyDoctor({
          doctorId: selectedDoctor._id,
          action: verifyAction,
          notes: verifyNotes,
        })
      ).unwrap();

      showToast(
        verifyAction === "approve"
          ? "Doctor verificado exitosamente"
          : "Verificación rechazada",
        "success"
      );
      setShowVerifyDialog(false);
      dispatch(fetchDoctorsList({ page: doctorPage, q: doctorSearch, status: doctorStatus }));
      dispatch(fetchDashboardStats());
    } catch (err) {
      showToast(err || "Error al verificar doctor", "error");
    }
  };

  const handleVerifyDocuments = async (action) => {
    if (!selectedDoctor) return;
    try {
      await dispatch(
        verifyDoctorDocuments({ doctorId: selectedDoctor._id, action }),
      ).unwrap();
      showToast(
        action === "approve"
          ? "Documentos verificados. El médico ya está activo y visible."
          : "Documentos rechazados. El médico sigue inactivo.",
        "success",
      );
      dispatch(fetchDoctorDetail(selectedDoctor._id));
      dispatch(fetchDoctorsList({ page: doctorPage, q: doctorSearch, status: doctorStatus }));
      dispatch(fetchDashboardStats());
    } catch (err) {
      showToast(err || "Error al verificar documentos", "error");
    }
  };

  // Rejecting documents requires a reason; captured in a small inline panel.
  const [docRejectOpen, setDocRejectOpen] = useState(false);
  const [docRejectNotes, setDocRejectNotes] = useState("");
  const [docBusyId, setDocBusyId] = useState(null);
  const docReplaceRefs = useRef({});

  const handleConfirmRejectDocuments = async () => {
    if (!selectedDoctor) return;
    if (!docRejectNotes.trim()) {
      showToast("Escribe el motivo del rechazo.", "error");
      return;
    }
    try {
      await dispatch(
        verifyDoctorDocuments({
          doctorId: selectedDoctor._id,
          action: "reject",
          notes: docRejectNotes.trim(),
        }),
      ).unwrap();
      showToast("Documentos rechazados. Se notificó al médico.", "success");
      setDocRejectOpen(false);
      setDocRejectNotes("");
      dispatch(fetchDoctorDetail(selectedDoctor._id));
      dispatch(fetchDoctorsList({ page: doctorPage, q: doctorSearch, status: doctorStatus }));
      dispatch(fetchDashboardStats());
    } catch (err) {
      showToast(err || "Error al rechazar documentos", "error");
    }
  };

  const handleAdminDeleteDoc = async (doc) => {
    if (!selectedDoctor) return;
    if (!window.confirm(`¿Eliminar el documento "${doc.originalName}"?`)) return;
    setDocBusyId(doc._id);
    try {
      await dispatch(
        adminDeleteDoctorDocument({ doctorId: selectedDoctor._id, documentId: doc._id }),
      ).unwrap();
      showToast("Documento eliminado.", "success");
      dispatch(fetchDoctorDetail(selectedDoctor._id));
    } catch (err) {
      showToast(err || "Error al eliminar el documento", "error");
    } finally {
      setDocBusyId(null);
    }
  };

  const handleAdminReplaceDoc = async (doc, file) => {
    if (!selectedDoctor || !file) return;
    if (file.type !== "application/pdf") {
      showToast("Solo se permiten archivos PDF.", "error");
      return;
    }
    setDocBusyId(doc._id);
    try {
      await dispatch(
        adminReplaceDoctorDocument({ doctorId: selectedDoctor._id, documentId: doc._id, file }),
      ).unwrap();
      showToast("Documento reemplazado.", "success");
      dispatch(fetchDoctorDetail(selectedDoctor._id));
    } catch (err) {
      showToast(err || "Error al reemplazar el documento", "error");
    } finally {
      setDocBusyId(null);
      if (docReplaceRefs.current[doc._id]) docReplaceRefs.current[doc._id].value = "";
    }
  };

  // Document files require the auth header, so fetch them as blobs (a plain <a>
  // navigation would hit Vercel and can't send the admin token).
  const fetchDocBlobUrl = async (doc) => {
    // /admin-prefixed so the axios interceptor sends the ADMIN token.
    const res = await axiosInstance.get(`/admin/documents/${doc.filename}`, {
      responseType: "blob",
    });
    return URL.createObjectURL(res.data);
  };
  const handleOpenDoc = async (doc) => {
    try {
      const url = await fetchDocBlobUrl(doc);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast("No se pudo abrir el documento.", "error");
    }
  };
  const handleDownloadDoc = async (doc) => {
    try {
      const url = await fetchDocBlobUrl(doc);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.originalName || doc.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast("No se pudo descargar el documento.", "error");
    }
  };

  // Reviewing a proposed document change (per document).
  const [changeRejectDocId, setChangeRejectDocId] = useState(null);
  const [changeRejectNotes, setChangeRejectNotes] = useState("");

  const handleApproveDocChange = async (doc) => {
    if (!selectedDoctor) return;
    setDocBusyId(doc._id);
    try {
      await dispatch(
        reviewDocumentChange({ doctorId: selectedDoctor._id, documentId: doc._id, action: "approve" }),
      ).unwrap();
      showToast("Cambio aprobado. El documento fue reemplazado.", "success");
      dispatch(fetchDoctorDetail(selectedDoctor._id));
    } catch (err) {
      showToast(err || "Error al aprobar el cambio", "error");
    } finally {
      setDocBusyId(null);
    }
  };

  const handleConfirmRejectDocChange = async (doc) => {
    if (!selectedDoctor) return;
    if (!changeRejectNotes.trim()) {
      showToast("Escribe el motivo del rechazo.", "error");
      return;
    }
    setDocBusyId(doc._id);
    try {
      await dispatch(
        reviewDocumentChange({
          doctorId: selectedDoctor._id,
          documentId: doc._id,
          action: "reject",
          notes: changeRejectNotes.trim(),
        }),
      ).unwrap();
      showToast("Cambio rechazado. Se mantiene el documento anterior.", "success");
      setChangeRejectDocId(null);
      setChangeRejectNotes("");
      dispatch(fetchDoctorDetail(selectedDoctor._id));
    } catch (err) {
      showToast(err || "Error al rechazar el cambio", "error");
    } finally {
      setDocBusyId(null);
    }
  };

  const openBlockDialog = (type, id, name) => {
    setBlockTarget({ type, id, name });
    setBlockReason("");
    setShowBlockDialog(true);
  };

  const confirmBlock = async () => {
    if (!blockTarget) return;
    const { type, id } = blockTarget;
    try {
      if (type === "doctor") {
        await dispatch(blockDoctor({ doctorId: id, reason: blockReason })).unwrap();
      } else {
        await dispatch(blockPatient({ patientId: id, reason: blockReason })).unwrap();
      }
      showToast("Usuario bloqueado", "success");
      dispatch(fetchDashboardStats());
    } catch (err) {
      showToast(err || "Error al bloquear usuario", "error");
    }
  };

  const openDeleteDoctorDialog = (id, name) => {
    setDeleteDoctorTarget({ id, name });
    setDeleteDoctorReason("");
    setDeleteDoctorPassword("");
    setDeleteDoctorError("");
    setShowDeleteDoctorDialog(true);
  };

  const confirmDeleteDoctor = async () => {
    if (!deleteDoctorTarget) return;
    if (!deleteDoctorPassword.trim()) {
      setDeleteDoctorError("Ingresa tu contraseña para confirmar.");
      return;
    }
    const { id } = deleteDoctorTarget;
    try {
      await dispatch(
        deleteDoctorAdmin({
          doctorId: id,
          password: deleteDoctorPassword,
          reasonText: deleteDoctorReason,
        }),
      ).unwrap();
      setShowDeleteDoctorDialog(false);
      showToast("Cuenta del médico eliminada.", "success");
      dispatch(clearSelectedDoctor());
      dispatch(fetchDoctorsList({ page: doctorPage, q: doctorSearch, status: doctorStatus }));
      dispatch(fetchDashboardStats());
    } catch (err) {
      setDeleteDoctorError(err || "No se pudo eliminar la cuenta del médico.");
    }
  };

  const handleUnblock = async (type, id) => {
    try {
      if (type === "doctor") {
        await dispatch(unblockDoctor(id)).unwrap();
      } else {
        await dispatch(unblockPatient(id)).unwrap();
      }
      showToast("Usuario desbloqueado", "success");
      dispatch(fetchDashboardStats());
    } catch (err) {
      showToast(err || "Error al desbloquear usuario", "error");
    }
  };

  const handleToggleVideoCalls = async (doctorId, enable) => {
    try {
      if (enable) {
        await dispatch(enableDoctorVideoCalls(doctorId)).unwrap();
        showToast("Video llamadas habilitadas para este doctor", "success");
      } else {
        await dispatch(disableDoctorVideoCalls(doctorId)).unwrap();
        showToast("Video llamadas deshabilitadas para este doctor", "success");
      }
    } catch (err) {
      showToast(err || "Error al actualizar video llamadas", "error");
    }
  };

  // Track D: admin changes a doctor's standardized specialty
  const handleChangeSpecialty = async (doctorId, profession) => {
    if (!profession) return;
    try {
      await dispatch(updateDoctorAdmin({ doctorId, fields: { profession } })).unwrap();
      showToast("Especialidad actualizada", "success");
    } catch (err) {
      showToast(err || "No se pudo actualizar la especialidad", "error");
    }
  };

  // Track D: admin resends the email-verification code to a doctor
  const handleResendVerification = async (doctorId) => {
    try {
      const msg = await dispatch(resendDoctorVerification(doctorId)).unwrap();
      showToast(msg || "Correo de verificación reenviado", "success");
    } catch (err) {
      showToast(err || "No se pudo reenviar el correo de verificación", "error");
    }
  };

  const handleLogout = () => {
    dispatch(logoutAdmin());
    navigate("/admin/login", { replace: true });
  };

  const getDocumentTypeLabel = (type) => {
    const labels = {
      id: "Cédula",
      degree: "Título Universitario",
      certificate: "Certificado de habilitación",
      specialty: "Título de especialidad",
      ruc: "RUC",
      other: "Otros",
      license: "Licencia",
    };
    return labels[type] || type;
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: { bg: "bg-yellow-100", text: "text-yellow-800", label: "Pendiente" },
      approved: { bg: "bg-green-100", text: "text-green-800", label: "Aprobado" },
      rejected: { bg: "bg-red-100", text: "text-red-800", label: "Rechazado" },
    };
    const style = styles[status] || styles.pending;
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${style.bg} ${style.text}`}>
        {style.label}
      </span>
    );
  };

  const getAccountStatusBadge = (user) => {
    if (user.isBlocked) {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800">
          Bloqueado
        </span>
      );
    }
    // "Estado" = Activo/Inactivo. For doctors this is the DOCUMENT gate
    // (isVerified): a doctor is Activo — and visible/bookable by patients — only
    // once their documents are approved. Patients (no isVerified) fall back to
    // the isActive soft-delete flag.
    const isDoctorLike = typeof user.isVerified === "boolean";
    const active = isDoctorLike ? user.isVerified === true : user.isActive !== false;
    if (!active) {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
          Inactivo
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
        Activo
      </span>
    );
  };

  const token = getAdminToken();

  if (!token) {
    return null;
  }

  if (loading.fetchMe && !admin) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-sm" style={{ color: "#555" }}>
          Cargando...
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-2 sm:px-4 pt-0">
      {/* Header */}
      <div className="sticky top-0 z-10 mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "#1C1C1E" }}>
            Panel de Administración
          </h1>
          <p className="text-sm mt-1" style={{ color: "#555" }}>
            Vista general de la plataforma
          </p>
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <span className="text-sm" style={{ color: "#555" }}>
            {admin?.fullName}
          </span>
          <Button onClick={handleLogout} variant="secondary" className="text-sm">
            Cerrar Sesión
          </Button>
        </div>
      </div>

      {/* Tab nav */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {TABS.map((tab) => {
          const pending = tabPendingCount(tab.key);
          return (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className="rounded-xl px-4 py-2 text-sm font-medium transition-colors"
            style={{
              backgroundColor: activeTab === tab.key ? "#70C1E3" : "rgba(255,255,255,0.9)",
              color: "#1C1C1E",
            }}
          >
            <span className="inline-flex items-center gap-2">
              {tab.label}
              {pending > 0 && (
                <span
                  className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] font-semibold"
                  title={`${pending} pendiente(s)`}
                >
                  {pending}
                </span>
              )}
            </span>
          </button>
          );
        })}
      </div>

      {/* Doctor specialty-change requests — approve/reject */}
      {activeTab === "specialty" && (
        <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
            Solicitudes de cambio de especialidad ({specialtyChangeRequests.length})
          </h2>
          <p className="text-sm mb-4" style={{ color: "#555" }}>
            Médicos verificados que solicitaron cambiar su especialidad. Aprobar aplica el cambio en su perfil.
          </p>
          {specialtyLoading ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>Cargando...</p>
          ) : specialtyChangeRequests.length === 0 ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>No hay solicitudes pendientes.</p>
          ) : (
            <ul className="space-y-3">
              {specialtyChangeRequests.map((req) => (
                <li
                  key={req._id}
                  className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  style={{ borderColor: "#E5E7EB" }}
                >
                  <div className="min-w-0">
                    <p className="font-semibold" style={{ color: "#1C1C1E" }}>
                      {req.doctor?.fullName || "Doctor"}
                    </p>
                    <p className="text-sm" style={{ color: "#555" }}>{req.doctor?.email || ""}</p>
                    <p className="text-sm mt-1" style={{ color: "#1C1C1E" }}>
                      <span style={{ color: "#888" }}>{getSpecialtyLabel(req.currentProfession, "es") || "—"}</span>
                      {" → "}
                      <strong>{getSpecialtyLabel(req.requestedProfession, "es")}</strong>
                    </p>
                    <p className="text-xs mt-1" style={{ color: "#888" }}>
                      Solicitado: {new Date(req.createdAt).toLocaleString("es-ES")}
                    </p>
                    {req.document?.filename ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs" style={{ color: "#374151" }}>
                          Documento:{" "}
                          <strong>{req.document.originalName || req.document.filename}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenDoc(req.document)}
                          className="text-xs font-semibold underline"
                          style={{ color: "#2563EB" }}
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(req.document)}
                          className="text-xs font-semibold underline"
                          style={{ color: "#2563EB" }}
                        >
                          Descargar
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs font-semibold" style={{ color: "#B91C1C" }}>
                        Sin documento adjunto — no se puede aprobar.
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApproveSpecialty(req)}
                      disabled={!req.document?.filename}
                      title={!req.document?.filename ? "La solicitud no tiene documento adjunto" : undefined}
                      className="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{ backgroundColor: "#16A34A" }}
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectSpecialty(req)}
                      className="rounded-xl border px-4 py-2 text-sm font-medium hover:bg-gray-50"
                      style={{ borderColor: "#E5E7EB", color: "#555" }}
                    >
                      Rechazar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === "personal-data" && (
        <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
            Solicitudes de cambio de datos personales ({personalDataChangeRequests.length})
          </h2>
          <p className="text-sm mb-4" style={{ color: "#555" }}>
            Aprobar aplica los cambios en el perfil del médico y reemplaza su documento de cédula. No cambia su visibilidad.
          </p>
          {personalDataLoading ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>Cargando...</p>
          ) : personalDataChangeRequests.length === 0 ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>No hay solicitudes pendientes.</p>
          ) : (
            <ul className="space-y-3">
              {personalDataChangeRequests.map((req) => {
                const r = req.requested || {};
                const c = req.current || {};
                const gLabel = (g) =>
                  g === "Male" ? "Masculino" : g === "Female" ? "Femenino" : g === "Diverse" ? "Diverso" : (g || "—");
                const fmtD = (d) => (d ? new Date(d).toLocaleDateString("es-ES") : "—");
                const rows = [];
                if (r.fullName != null) rows.push(["Nombre", c.fullName || "—", r.fullName]);
                if (r.birthDate != null) rows.push(["Fecha de nacimiento", fmtD(c.birthDate), fmtD(r.birthDate)]);
                if (r.gender != null) rows.push(["Género", gLabel(c.gender), gLabel(r.gender)]);
                if (r.documentId != null) rows.push(["Cédula", c.documentId || "—", r.documentId]);
                return (
                  <li
                    key={req._id}
                    className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    style={{ borderColor: "#E5E7EB" }}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold" style={{ color: "#1C1C1E" }}>
                        {req.doctor?.fullName || "Doctor"}
                      </p>
                      <p className="text-sm" style={{ color: "#555" }}>{req.doctor?.email || ""}</p>
                      <div className="mt-1 space-y-0.5">
                        {rows.map(([label, from, to]) => (
                          <p key={label} className="text-sm" style={{ color: "#1C1C1E" }}>
                            <span style={{ color: "#6B7280" }}>{label}: </span>
                            <span style={{ color: "#888" }}>{from}</span>
                            {" → "}
                            <strong>{to}</strong>
                          </p>
                        ))}
                      </div>
                      <p className="text-xs mt-1" style={{ color: "#888" }}>
                        Solicitado: {new Date(req.createdAt).toLocaleString("es-ES")}
                      </p>
                      {req.document?.filename ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="text-xs" style={{ color: "#374151" }}>
                            Documento (cédula):{" "}
                            <strong>{req.document.originalName || req.document.filename}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenDoc(req.document)}
                            className="text-xs font-semibold underline"
                            style={{ color: "#2563EB" }}
                          >
                            Ver
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(req.document)}
                            className="text-xs font-semibold underline"
                            style={{ color: "#2563EB" }}
                          >
                            Descargar
                          </button>
                        </div>
                      ) : (
                        <p className="mt-2 text-xs font-semibold" style={{ color: "#B91C1C" }}>
                          Sin documento adjunto — no se puede aprobar.
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApprovePersonalData(req)}
                        disabled={!req.document?.filename}
                        title={!req.document?.filename ? "La solicitud no tiene documento adjunto" : undefined}
                        className="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ backgroundColor: "#16A34A" }}
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectPersonalData(req)}
                        className="rounded-xl border px-4 py-2 text-sm font-medium hover:bg-gray-50"
                        style={{ borderColor: "#E5E7EB", color: "#555" }}
                      >
                        Rechazar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Doctor sub-specialty requests — approve (with optional name edit) / reject */}
      {activeTab === "subspecialty" && (
        <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
            Solicitudes de subespecialidad ({subSpecialtyRequests.length})
          </h2>
          <p className="text-sm mb-4" style={{ color: "#555" }}>
            Médicos que solicitaron agregar una subespecialidad. Puedes editar el nombre al aprobar. Aprobar la agrega a su perfil (visible para pacientes).
          </p>
          {subSpecialtyLoading ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>Cargando...</p>
          ) : subSpecialtyRequests.length === 0 ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>No hay solicitudes pendientes.</p>
          ) : (
            <ul className="space-y-3">
              {subSpecialtyRequests.map((req) => (
                <li
                  key={req._id}
                  className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  style={{ borderColor: "#E5E7EB" }}
                >
                  <div className="min-w-0">
                    <p className="font-semibold" style={{ color: "#1C1C1E" }}>
                      {req.doctor?.fullName || "Doctor"}
                    </p>
                    <p className="text-sm" style={{ color: "#555" }}>{req.doctor?.email || ""}</p>
                    <p className="text-sm mt-1" style={{ color: "#1C1C1E" }}>
                      Subespecialidad: <strong>{req.name}</strong>
                    </p>
                    <p className="text-xs mt-1" style={{ color: "#888" }}>
                      Solicitado: {new Date(req.createdAt).toLocaleString("es-ES")}
                    </p>
                    {req.document?.filename ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs" style={{ color: "#374151" }}>
                          Documento:{" "}
                          <strong>{req.document.originalName || req.document.filename}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenDoc(req.document)}
                          className="text-xs font-semibold underline"
                          style={{ color: "#2563EB" }}
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(req.document)}
                          className="text-xs font-semibold underline"
                          style={{ color: "#2563EB" }}
                        >
                          Descargar
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs font-semibold" style={{ color: "#B91C1C" }}>
                        Sin documento adjunto — no se puede aprobar.
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApproveSubSpecialty(req)}
                      disabled={!req.document?.filename}
                      title={!req.document?.filename ? "La solicitud no tiene documento adjunto" : undefined}
                      className="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{ backgroundColor: "#16A34A" }}
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectSubSpecialty(req)}
                      className="rounded-xl border px-4 py-2 text-sm font-medium hover:bg-gray-50"
                      style={{ borderColor: "#E5E7EB", color: "#555" }}
                    >
                      Rechazar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Account closures — permanent record of who left, when, and why */}
      {activeTab === "closures" && (
        <div className="space-y-4">
          {/* Stat tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Total cerradas", value: accountClosuresStats?.total ?? 0 },
              { label: "Últimos 30 días", value: accountClosuresStats?.last30Days ?? 0 },
              { label: "Médicos", value: accountClosuresStats?.byType?.doctor ?? 0 },
              { label: "Pacientes", value: accountClosuresStats?.byType?.patient ?? 0 },
            ].map((tile) => (
              <div key={tile.label} className="rounded-2xl bg-white/90 p-4 shadow-sm">
                <p className="text-2xl font-bold" style={{ color: "#1C1C1E" }}>{tile.value}</p>
                <p className="text-sm" style={{ color: "#555" }}>{tile.label}</p>
              </div>
            ))}
          </div>

          {/* Breakdown by reason */}
          {accountClosuresStats?.byReason && (
            <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
              <h3 className="text-sm font-semibold mb-3" style={{ color: "#1C1C1E" }}>
                Motivos de cierre
              </h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(accountClosuresStats.byReason)
                  .sort((a, b) => b[1] - a[1])
                  .map(([code, count]) => (
                    <span
                      key={code}
                      className="rounded-full border px-3 py-1 text-sm"
                      style={{ borderColor: "#E5E7EB", color: "#555" }}
                    >
                      {CLOSURE_REASON_LABELS[code] || code}: <strong style={{ color: "#1C1C1E" }}>{count}</strong>
                    </span>
                  ))}
              </div>
            </div>
          )}

          {/* Filters + list */}
          <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                Cuentas cerradas ({accountClosures.total})
              </h2>
              <div className="flex gap-2">
                <select
                  value={closureType}
                  onChange={(e) => { setClosureType(e.target.value); setClosurePage(1); }}
                  className="rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: "#E5E7EB", color: "#555" }}
                >
                  <option value="">Todos los tipos</option>
                  <option value="doctor">Médico</option>
                  <option value="patient">Paciente</option>
                  <option value="secretary">Secretaria</option>
                </select>
                <select
                  value={closureReason}
                  onChange={(e) => { setClosureReason(e.target.value); setClosurePage(1); }}
                  className="rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: "#E5E7EB", color: "#555" }}
                >
                  <option value="">Todos los motivos</option>
                  {Object.entries(CLOSURE_REASON_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            {closuresLoading ? (
              <p className="text-sm py-8 text-center" style={{ color: "#555" }}>Cargando...</p>
            ) : accountClosures.items.length === 0 ? (
              <p className="text-sm py-8 text-center" style={{ color: "#555" }}>
                No hay cuentas cerradas registradas.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    {/* Anonymized log (GDPR Art. 17): non-identifying stats only —
                        no name, email, or free-text comment. */}
                    <thead>
                      <tr style={{ color: "#888" }} className="text-left">
                        <th className="py-2 pr-4 font-medium">Tipo</th>
                        <th className="py-2 pr-4 font-medium">Especialidad</th>
                        <th className="py-2 pr-4 font-medium">Motivo</th>
                        <th className="py-2 pr-4 font-medium">Miembro desde</th>
                        <th className="py-2 pr-4 font-medium">Fecha de cierre</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accountClosures.items.map((c) => (
                        <tr key={c._id} className="border-t" style={{ borderColor: "#F0F0F0" }}>
                          <td className="py-2 pr-4" style={{ color: "#1C1C1E" }}>{CLOSURE_TYPE_LABELS[c.accountType] || c.accountType}</td>
                          <td className="py-2 pr-4" style={{ color: "#555" }}>{c.specialty ? getSpecialtyLabel(c.specialty, "es") : "—"}</td>
                          <td className="py-2 pr-4" style={{ color: "#555" }}>{CLOSURE_REASON_LABELS[c.reasonCode] || c.reasonCode}</td>
                          <td className="py-2 pr-4" style={{ color: "#555" }}>{c.memberSince ? formatClosureDate(c.memberSince) : "—"}</td>
                          <td className="py-2 pr-4" style={{ color: "#555" }}>{formatClosureDate(c.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {accountClosures.totalPages > 1 && (
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <button
                      type="button"
                      disabled={closurePage <= 1}
                      onClick={() => setClosurePage((p) => Math.max(1, p - 1))}
                      className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40"
                      style={{ borderColor: "#E5E7EB", color: "#555" }}
                    >
                      Anterior
                    </button>
                    <span className="text-sm" style={{ color: "#555" }}>
                      Página {accountClosures.page} de {accountClosures.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={closurePage >= accountClosures.totalPages}
                      onClick={() => setClosurePage((p) => p + 1)}
                      className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40"
                      style={{ borderColor: "#E5E7EB", color: "#555" }}
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* #6: app config — runtime settings editable without a redeploy */}
      {activeTab === "config" && (
        <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
            Configuración de la aplicación
          </h2>
          <p className="text-sm mb-4" style={{ color: "#555" }}>
            Valores editables sin necesidad de volver a desplegar. Los marcados como
            "público" los pueden leer las apps.
          </p>

          {/* Add new */}
          <div className="mb-6 rounded-xl border p-4" style={{ borderColor: "#E5E7EB" }}>
            <p className="text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>Añadir / actualizar</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                className="rounded-lg border px-3 py-2 text-sm"
                style={{ borderColor: "#E5E7EB" }}
                placeholder="Clave (ej. supportEmail)"
                value={newConfig.key}
                onChange={(e) => setNewConfig((c) => ({ ...c, key: e.target.value }))}
              />
              <input
                className="rounded-lg border px-3 py-2 text-sm"
                style={{ borderColor: "#E5E7EB" }}
                placeholder="Valor"
                value={newConfig.value}
                onChange={(e) => setNewConfig((c) => ({ ...c, value: e.target.value }))}
              />
              <input
                className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
                style={{ borderColor: "#E5E7EB" }}
                placeholder="Descripción (opcional)"
                value={newConfig.description}
                onChange={(e) => setNewConfig((c) => ({ ...c, description: e.target.value }))}
              />
            </div>
            <div className="mt-2 flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm" style={{ color: "#555" }}>
                <input
                  type="checkbox"
                  checked={newConfig.isPublic}
                  onChange={(e) => setNewConfig((c) => ({ ...c, isPublic: e.target.checked }))}
                />
                Público (legible por las apps)
              </label>
              <button
                type="button"
                onClick={handleAddConfig}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90"
                style={{ backgroundColor: "#70C1E3" }}
              >
                Guardar
              </button>
            </div>
          </div>

          {/* List */}
          {appConfigLoading ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>Cargando...</p>
          ) : appConfig.length === 0 ? (
            <p className="text-sm py-8 text-center" style={{ color: "#555" }}>
              No hay configuración todavía.
            </p>
          ) : (
            <ul className="space-y-3">
              {appConfig.map((c) => (
                <ConfigRow
                  key={c.key}
                  entry={c}
                  onSave={handleSaveConfig}
                  onDelete={handleDeleteConfig}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === "statistics" && (
        <>
          {/* Stat tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
            {STAT_TILES.map((tile) => (
              <div key={tile.key} className="rounded-2xl bg-white/90 p-4 shadow-sm">
                <p className="text-2xl font-bold" style={{ color: "#1C1C1E" }}>
                  {loading.fetchStats || !stats ? "—" : stats[tile.key] ?? 0}
                </p>
                <p className="text-xs mt-1" style={{ color: "#555" }}>
                  {tile.label}
                </p>
              </div>
            ))}
          </div>
          {error.fetchStats && (
            <div className="rounded-lg bg-red-50 p-3 text-sm mb-6" style={{ color: "#991b1b" }}>
              Error al cargar estadísticas: {error.fetchStats}
            </div>
          )}

          {/* Granularity selector */}
          <div className="flex gap-2 mb-6">
            {GRANULARITIES.map((g) => (
              <button
                key={g.key}
                onClick={() => setStatsGranularity(g.key)}
                className="rounded-lg px-3 py-1.5 text-sm font-medium"
                style={{
                  backgroundColor: statsGranularity === g.key ? "#70C1E3" : "rgba(255,255,255,0.9)",
                  color: "#1C1C1E",
                }}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard title="Pacientes nuevos" subtitle="Nuevos registros por período">
              {loading.fetchNewPatientsStats ? (
                <div className="text-center py-8 text-sm" style={{ color: "#555" }}>Cargando...</div>
              ) : (
                <BarChart data={newPatientsStats} dataKey="count" xKey="name" legendLabel="pacientes" hideLegend />
              )}
            </ChartCard>
            <ChartCard title="Doctores nuevos" subtitle="Nuevos registros por período">
              {loading.fetchNewDoctorsStats ? (
                <div className="text-center py-8 text-sm" style={{ color: "#555" }}>Cargando...</div>
              ) : (
                <BarChart data={newDoctorsStats} dataKey="count" xKey="name" colors={["#8b5cf6"]} legendLabel="doctores" hideLegend />
              )}
            </ChartCard>
          </div>
        </>
      )}

      {activeTab === "doctors" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                  Doctores ({doctorsList.total})
                </h2>
                <div className="flex gap-2 flex-wrap">
                  <input
                    type="text"
                    value={doctorSearch}
                    onChange={(e) => setDoctorSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && runDoctorSearch()}
                    placeholder="Buscar por nombre o email"
                    className="rounded-lg border px-3 py-1.5 text-sm"
                    style={{ borderColor: "#E5E7EB" }}
                  />
                  <select
                    value={doctorStatus}
                    onChange={(e) => {
                      setDoctorStatus(e.target.value);
                      setDoctorPage(1);
                    }}
                    className="rounded-lg border px-3 py-1.5 text-sm"
                    style={{ borderColor: "#E5E7EB" }}
                  >
                    <option value="">Todos</option>
                    <option value="pending">Pago pendiente</option>
                    <option value="documents-pending">Documentos por verificar</option>
                    <option value="blocked">Bloqueados</option>
                    <option value="active">Activos</option>
                  </select>
                  <button
                    onClick={runDoctorSearch}
                    className="rounded-lg px-3 py-1.5 text-sm font-medium"
                    style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                  >
                    Buscar
                  </button>
                </div>
              </div>

              {loading.fetchDoctorsList ? (
                <div className="text-center py-8 text-sm" style={{ color: "#555" }}>
                  Cargando...
                </div>
              ) : error.fetchDoctorsList ? (
                <div className="rounded-lg bg-red-50 p-4 text-sm" style={{ color: "#991b1b" }}>
                  Error: {error.fetchDoctorsList}
                </div>
              ) : doctorsList.items.length === 0 ? (
                <div className="text-center py-8 text-sm" style={{ color: "#555" }}>
                  No hay doctores que coincidan
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left border-b" style={{ borderColor: "#E5E7EB", color: "#555" }}>
                        <th className="py-2 pr-2">Nombre</th>
                        <th className="py-2 pr-2">Email</th>
                        <th className="py-2 pr-2">Estado</th>
                        <th className="py-2 pr-2">Pago</th>
                        <th className="py-2 pr-2">Registro</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doctorsList.items.map((doctor) => {
                        const pendingReasons = getDoctorPendingReasons(doctor, pendingSpecialtyDoctorIds);
                        return (
                        <tr
                          key={doctor._id}
                          className={`border-b cursor-pointer hover:bg-gray-50 ${
                            selectedDoctor?._id === doctor._id ? "bg-blue-50" : ""
                          }`}
                          style={{ borderColor: "#F3F4F6" }}
                          onClick={() => handleViewDoctor(doctor._id)}
                        >
                          <td className="py-2 pr-2 font-medium" style={{ color: "#1C1C1E" }}>
                            <span className="inline-flex items-center gap-2">
                              {pendingReasons.length > 0 && (
                                <span
                                  className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 flex-shrink-0"
                                  title={`Pendiente: ${pendingReasons.join(", ")}`}
                                  aria-label={`Pendiente: ${pendingReasons.join(", ")}`}
                                />
                              )}
                              {doctor.fullName}
                            </span>
                          </td>
                          <td className="py-2 pr-2" style={{ color: "#555" }}>
                            {doctor.email}
                          </td>
                          <td className="py-2 pr-2">{getAccountStatusBadge(doctor)}</td>
                          <td className="py-2 pr-2">{getStatusBadge(doctor.verificationStatus)}</td>
                          <td className="py-2 pr-2" style={{ color: "#555" }}>
                            {formatDate(doctor.createdAt)}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="flex items-center justify-between mt-3 text-sm" style={{ color: "#555" }}>
                    <span>
                      Página {doctorsList.page} de {doctorsList.totalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        disabled={doctorPage <= 1}
                        onClick={() => setDoctorPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1 rounded-lg border disabled:opacity-40"
                        style={{ borderColor: "#E5E7EB" }}
                      >
                        Anterior
                      </button>
                      <button
                        disabled={doctorPage >= doctorsList.totalPages}
                        onClick={() => setDoctorPage((p) => p + 1)}
                        className="px-3 py-1 rounded-lg border disabled:opacity-40"
                        style={{ borderColor: "#E5E7EB" }}
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Doctor Detail Panel */}
          <div className="lg:col-span-1">
            {selectedDoctor ? (
              <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                    Detalles del Doctor
                  </h2>
                  <button
                    onClick={() => dispatch(clearSelectedDoctor())}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    ✕
                  </button>
                </div>

                {loading.fetchDoctorDetail ? (
                  <div className="text-center py-8">
                    <div className="text-sm" style={{ color: "#555" }}>
                      Cargando...
                    </div>
                  </div>
                ) : error.fetchDoctorDetail ? (
                  <div className="rounded-lg bg-red-50 p-4 text-sm mb-4" style={{ color: "#991b1b" }}>
                    {error.fetchDoctorDetail}
                  </div>
                ) : (
                  <>
                    <h4 className="font-semibold mb-2 text-sm" style={{ color: "#1C1C1E" }}>
                      Estadísticas de citas
                    </h4>
                    <AppointmentStatsRow stats={selectedDoctorStats} loading={loading.fetchDoctorAppointmentStats} />

                    <div className="mb-4">
                      <h3 className="font-semibold mb-2 inline-flex items-center gap-2" style={{ color: "#1C1C1E" }}>
                        {getDoctorPendingReasons(selectedDoctor, pendingSpecialtyDoctorIds).length > 0 && (
                          <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 flex-shrink-0" />
                        )}
                        {selectedDoctor.fullName}
                      </h3>
                      {getDoctorPendingReasons(selectedDoctor, pendingSpecialtyDoctorIds).length > 0 && (
                        <div className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs" style={{ color: "#991b1b" }}>
                          Pendiente: {getDoctorPendingReasons(selectedDoctor, pendingSpecialtyDoctorIds).join(", ")}
                        </div>
                      )}
                      <div className="flex items-center gap-2 mb-2">
                        {getAccountStatusBadge(selectedDoctor)}
                        {getStatusBadge(selectedDoctor.verificationStatus)}
                      </div>
                      <InfoRow label="Email" value={selectedDoctor.email} />
                      <InfoRow label="Profesión" value={getSpecialtyLabel(selectedDoctor.profession, "es")} />
                      <InfoRow label="Duración de consulta" value={selectedDoctor.defaultDurationMinutes ? `${selectedDoctor.defaultDurationMinutes} min` : null} />
                      <InfoRow label="Plan de suscripción" value={selectedDoctor.subscriptionPlan} />
                      <InfoRow label="Videollamadas habilitadas" value={selectedDoctor.videoCallsEnabled ? "Sí" : "No"} />
                      <InfoRow label="Pago (acceso a la plataforma)" value={
                        selectedDoctor.verificationStatus === "approved" ? "Aprobado" :
                        selectedDoctor.verificationStatus === "rejected" ? "Rechazado" : "Pendiente"
                      } />
                      <InfoRow label="Documentos" value={
                        { none: "Sin enviar", pending: "Pendientes de revisión", approved: "Aprobados", rejected: "Rechazados" }[selectedDoctor.documentStatus || "none"]
                      } />
                      <InfoRow label="Estado (visible a pacientes)" value={selectedDoctor.isVerified ? "Activo" : "Inactivo"} />
                      <InfoRow label="Acceso aprobado el" value={formatDate(selectedDoctor.verifiedAt)} />
                      <InfoRow label="Registrado el" value={formatDate(selectedDoctor.createdAt)} />
                      {selectedDoctor.isBlocked && (
                        <InfoRow label="Motivo de bloqueo" value={selectedDoctor.blockedReason || "(sin especificar)"} />
                      )}
                      <ListRow label="Especialidades" items={selectedDoctor.specialties} />
                      <ListRow label="Subespecialidades" items={selectedDoctor.subSpecialties} />
                      <ListRow label="Idiomas" items={selectedDoctor.languages} />
                      <ListRow label="Modalidades" items={selectedDoctor.modalities} />
                      <ListRow label="Tratamientos" items={selectedDoctor.treatments} />
                      <ListRow label="Métodos de pago" items={selectedDoctor.paymentMethods} />
                      <ListRow
                        label="Clínicas"
                        items={(selectedDoctor.clinics || []).map((c) => (typeof c === "string" ? c : c.name))}
                      />
                      {selectedDoctor.biography && (
                        <div className="py-1 text-sm">
                          <span style={{ color: "#555" }}>Biografía: </span>
                          <span style={{ color: "#1C1C1E" }}>{selectedDoctor.biography}</span>
                        </div>
                      )}
                      {selectedDoctor.verificationNotes && (
                        <div className="py-1 text-sm">
                          <span style={{ color: "#555" }}>Notas de verificación: </span>
                          <span style={{ color: "#1C1C1E" }}>{selectedDoctor.verificationNotes}</span>
                        </div>
                      )}
                    </div>

                    <div className="mb-4">
                      <h4 className="font-semibold mb-3 text-sm" style={{ color: "#1C1C1E" }}>
                        Documentos ({(selectedDoctor.documents || []).length})
                      </h4>
                      {/* Existing review note (approval/rejection reason). */}
                      {selectedDoctor.documentReviewNotes && (
                        <div className="mb-3 rounded-lg bg-amber-50 p-3 text-xs border" style={{ borderColor: "#FCD34D", color: "#92400E" }}>
                          <span className="font-semibold">Nota de revisión: </span>
                          {selectedDoctor.documentReviewNotes}
                        </div>
                      )}
                      {/* Required-document checklist: pending until each is uploaded. */}
                      <div className="mb-3 rounded-lg border p-3" style={{ borderColor: "#E5E7EB" }}>
                        <p className="text-xs font-semibold mb-2" style={{ color: "#1C1C1E" }}>Documentos obligatorios</p>
                        <div className="space-y-1">
                          {REQUIRED_DOC_TYPES.map((r) => {
                            const present = selectedDocTypesPresent.has(r.type);
                            return (
                              <div key={r.type} className="flex items-center justify-between text-xs">
                                <span style={{ color: "#1C1C1E" }}>{r.label}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-full font-medium ${present ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"}`}
                                >
                                  {present ? "Subido" : "Pendiente"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="space-y-2">
                        {(selectedDoctor.documents || []).length === 0 && (
                          <p className="text-xs" style={{ color: "#9CA3AF" }}>El médico aún no ha subido documentos.</p>
                        )}
                        {(selectedDoctor.documents || []).map((doc) => (
                          <div
                            key={doc._id}
                            className="p-3 rounded-lg border border-gray-200 bg-gray-50"
                          >
                            <div className="flex items-center justify-between mb-2 gap-2">
                              <span className="text-sm font-medium truncate" style={{ color: "#1C1C1E" }}>
                                {doc.originalName}
                              </span>
                              <span className="text-xs px-2 py-1 rounded bg-blue-100 flex-shrink-0" style={{ color: "#1C1C1E" }}>
                                {getDocumentTypeLabel(doc.documentType)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleOpenDoc(doc)}
                                className="text-xs px-2 py-1 rounded bg-blue-100 hover:bg-blue-200 transition-colors"
                                style={{ color: "#1C1C1E" }}
                              >
                                Abrir
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadDoc(doc)}
                                className="text-xs px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 transition-colors"
                                style={{ color: "#1C1C1E" }}
                              >
                                Descargar
                              </button>
                              <input
                                ref={(el) => (docReplaceRefs.current[doc._id] = el)}
                                type="file"
                                accept="application/pdf"
                                style={{ display: "none" }}
                                onChange={(e) => handleAdminReplaceDoc(doc, e.target.files[0])}
                              />
                              <button
                                type="button"
                                onClick={() => docReplaceRefs.current[doc._id]?.click()}
                                disabled={docBusyId === doc._id}
                                className="text-xs px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 transition-colors disabled:opacity-50"
                                style={{ color: "#92400E" }}
                              >
                                {docBusyId === doc._id ? "…" : "Reemplazar"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdminDeleteDoc(doc)}
                                disabled={docBusyId === doc._id}
                                className="text-xs px-2 py-1 rounded bg-red-100 hover:bg-red-200 transition-colors disabled:opacity-50"
                                style={{ color: "#991b1b" }}
                              >
                                Eliminar
                              </button>
                            </div>

                            {/* Proposed change awaiting review (the doctor asked to
                                replace this file after approval). */}
                            {doc.pendingChange && (
                              <div className="mt-2 rounded-lg border p-2" style={{ borderColor: "#FCD34D", backgroundColor: "#FFFBEB" }}>
                                <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                                  <span className="text-xs font-semibold" style={{ color: "#92400E" }}>
                                    Cambio propuesto: {doc.pendingChange.originalName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDoc({ filename: doc.pendingChange.filename, originalName: doc.pendingChange.originalName })}
                                    className="text-xs px-2 py-1 rounded bg-white hover:bg-gray-100 transition-colors border"
                                    style={{ borderColor: "#FCD34D", color: "#92400E" }}
                                  >
                                    Ver propuesto
                                  </button>
                                </div>
                                {changeRejectDocId === doc._id ? (
                                  <div>
                                    <textarea
                                      value={changeRejectNotes}
                                      onChange={(e) => setChangeRejectNotes(e.target.value)}
                                      rows={2}
                                      maxLength={500}
                                      placeholder="Motivo del rechazo del cambio…"
                                      className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
                                      style={{ borderColor: "#FCA5A5", color: "#1C1C1E" }}
                                    />
                                    <div className="flex gap-2 mt-2">
                                      <button
                                        type="button"
                                        onClick={() => { setChangeRejectDocId(null); setChangeRejectNotes(""); }}
                                        className="flex-1 text-xs rounded bg-white border px-2 py-1"
                                        style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
                                      >
                                        Cancelar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleConfirmRejectDocChange(doc)}
                                        disabled={!changeRejectNotes.trim() || docBusyId === doc._id}
                                        className="flex-1 text-xs rounded bg-red-600 text-white px-2 py-1 disabled:opacity-50"
                                      >
                                        Rechazar cambio
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleApproveDocChange(doc)}
                                      disabled={docBusyId === doc._id}
                                      className="flex-1 text-xs rounded bg-green-600 text-white px-2 py-1 disabled:opacity-50"
                                    >
                                      Aprobar cambio
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setChangeRejectDocId(doc._id); setChangeRejectNotes(""); }}
                                      className="flex-1 text-xs rounded bg-red-50 text-red-700 px-2 py-1"
                                    >
                                      Rechazar cambio
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {/* GATE 1 — Payment/access to the platform (to be replaced
                          by a payment portal). Does NOT affect patient visibility. */}
                      {selectedDoctor.verificationStatus === "pending" && (
                        <>
                          <Button
                            onClick={() => handleVerify("approve")}
                            variant="secondary"
                            fullWidth
                            className="bg-green-600 hover:bg-green-700 text-white"
                            disabled={loading.verifyDoctor}
                          >
                            Aprobar pago (acceso)
                          </Button>
                          <Button
                            onClick={() => handleVerify("reject")}
                            variant="secondary"
                            fullWidth
                            className="bg-red-600 hover:bg-red-700 text-white"
                            disabled={loading.verifyDoctor}
                          >
                            Rechazar pago (acceso)
                          </Button>
                        </>
                      )}
                      {/* Re-approve access for a previously rejected doctor. */}
                      {selectedDoctor.verificationStatus === "rejected" && (
                        <Button
                          onClick={() => handleVerify("approve")}
                          variant="secondary"
                          fullWidth
                          className="bg-green-600 hover:bg-green-700 text-white"
                          disabled={loading.verifyDoctor}
                        >
                          Aprobar pago (reactivar acceso)
                        </Button>
                      )}

                      {/* GATE 2 — Document verification = "active" / visible to
                          patients. Always shown in a doctor's detail panel so the
                          admin can always approve (button stays disabled until all
                          mandatory documents are present). */}
                      {selectedDoctor && (
                        <div className="pt-2 mt-1 border-t border-gray-100 space-y-2">
                          <p className="text-xs" style={{ color: "#555" }}>
                            {selectedDoctor.isVerified
                              ? "Documentos aprobados — el médico está activo y visible a pacientes."
                              : "Revisa los documentos subidos y aprueba al médico para activarlo (hacerlo visible y reservable por los pacientes)."}
                          </p>
                          {!selectedDoctor.isVerified && (
                            <>
                              <Button
                                onClick={() => handleVerifyDocuments("approve")}
                                variant="secondary"
                                fullWidth
                                disabled={missingRequiredDocs.length > 0}
                                className="bg-green-600 hover:bg-green-700 text-white"
                              >
                                Aprobar médico (activar y hacer visible)
                              </Button>
                              {missingRequiredDocs.length > 0 && (
                                <p className="text-xs" style={{ color: "#991B1B" }}>
                                  Faltan documentos obligatorios: {missingRequiredDocs.map((r) => r.label).join(", ")}.
                                </p>
                              )}
                            </>
                          )}
                          {selectedDoctor.documentStatus !== "rejected" && !docRejectOpen && (
                            <Button
                              onClick={() => { setDocRejectOpen(true); setDocRejectNotes(""); }}
                              variant="secondary"
                              fullWidth
                              className="bg-red-50 text-red-700 hover:bg-red-100"
                            >
                              Rechazar documentos
                            </Button>
                          )}
                          {docRejectOpen && (
                            <div className="rounded-xl border p-3" style={{ borderColor: "#FCA5A5", backgroundColor: "rgba(153,27,27,0.05)" }}>
                              <label className="block text-xs font-semibold mb-1" style={{ color: "#991B1B" }}>
                                Motivo del rechazo (obligatorio)
                              </label>
                              <textarea
                                value={docRejectNotes}
                                onChange={(e) => setDocRejectNotes(e.target.value)}
                                rows={3}
                                maxLength={500}
                                placeholder="Explica al médico qué debe corregir…"
                                className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-rose-200"
                                style={{ borderColor: "#FCA5A5", color: "#1C1C1E" }}
                              />
                              <div className="flex gap-2 mt-2">
                                <button
                                  type="button"
                                  onClick={() => { setDocRejectOpen(false); setDocRejectNotes(""); }}
                                  className="flex-1 rounded-lg bg-white px-3 py-2 text-sm font-medium border"
                                  style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={handleConfirmRejectDocuments}
                                  disabled={!docRejectNotes.trim()}
                                  className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                                >
                                  Rechazar y notificar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      {selectedDoctor.isBlocked ? (
                        <Button
                          onClick={() => handleUnblock("doctor", selectedDoctor._id)}
                          variant="secondary"
                          fullWidth
                          disabled={loading.blockUser}
                        >
                          Desbloquear doctor
                        </Button>
                      ) : (
                        <Button
                          onClick={() => openBlockDialog("doctor", selectedDoctor._id, selectedDoctor.fullName)}
                          variant="secondary"
                          fullWidth
                          className="bg-red-50 text-red-700 hover:bg-red-100"
                          disabled={loading.blockUser}
                        >
                          Bloquear doctor
                        </Button>
                      )}
                      {selectedDoctor.videoCallsEnabled ? (
                        <Button
                          onClick={() => handleToggleVideoCalls(selectedDoctor._id, false)}
                          variant="secondary"
                          fullWidth
                          className="bg-amber-50 text-amber-700 hover:bg-amber-100"
                          disabled={loading.toggleVideoCalls}
                        >
                          Deshabilitar videollamadas
                        </Button>
                      ) : (
                        <Button
                          onClick={() => handleToggleVideoCalls(selectedDoctor._id, true)}
                          variant="secondary"
                          fullWidth
                          className="bg-blue-50 text-blue-700 hover:bg-blue-100"
                          disabled={loading.toggleVideoCalls}
                        >
                          Habilitar videollamadas
                        </Button>
                      )}

                      {/* Track D: change standardized specialty */}
                      <div className="pt-2 border-t border-gray-100">
                        <label className="block text-xs font-semibold mb-1" style={{ color: "#555" }}>
                          Cambiar especialidad
                        </label>
                        <select
                          value={SPECIALTY_CODES.includes(selectedDoctor.profession) ? selectedDoctor.profession : ""}
                          onChange={(e) => handleChangeSpecialty(selectedDoctor._id, e.target.value)}
                          className="w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
                          style={{ borderColor: "#CCCCCC", color: "#1C1C1E" }}
                        >
                          {!SPECIALTY_CODES.includes(selectedDoctor.profession) && (
                            <option value="">
                              {selectedDoctor.profession
                                ? `${getSpecialtyLabel(selectedDoctor.profession, "es")} (sin estandarizar)`
                                : "Seleccionar…"}
                            </option>
                          )}
                          {getSpecialtyOptions("es").map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Track D: resend verification email (only if unverified) */}
                      {!selectedDoctor.emailVerifiedAt && (
                        <Button
                          onClick={() => handleResendVerification(selectedDoctor._id)}
                          variant="secondary"
                          fullWidth
                          className="bg-blue-50 text-blue-700 hover:bg-blue-100"
                        >
                          Reenviar correo de verificación
                        </Button>
                      )}

                      {/* Permanent deletion — separated as a destructive action. */}
                      <div className="pt-2 mt-2 border-t border-gray-100">
                        <Button
                          onClick={() => openDeleteDoctorDialog(selectedDoctor._id, selectedDoctor.fullName)}
                          variant="secondary"
                          fullWidth
                          className="bg-red-600 hover:bg-red-700 text-white"
                          disabled={loading.deleteDoctor}
                        >
                          Eliminar cuenta
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm sticky top-24">
                <p className="text-sm text-center py-8" style={{ color: "#555" }}>
                  Selecciona un doctor para ver sus detalles
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "patients" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                  Pacientes ({patientsList.total})
                </h2>
                <div className="flex gap-2 flex-wrap">
                  <input
                    type="text"
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && runPatientSearch()}
                    placeholder="Buscar por nombre o email"
                    className="rounded-lg border px-3 py-1.5 text-sm"
                    style={{ borderColor: "#E5E7EB" }}
                  />
                  <button
                    onClick={runPatientSearch}
                    className="rounded-lg px-3 py-1.5 text-sm font-medium"
                    style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                  >
                    Buscar
                  </button>
                </div>
              </div>

              {loading.fetchPatientsList ? (
                <div className="text-center py-8 text-sm" style={{ color: "#555" }}>
                  Cargando...
                </div>
              ) : error.fetchPatientsList ? (
                <div className="rounded-lg bg-red-50 p-4 text-sm" style={{ color: "#991b1b" }}>
                  Error: {error.fetchPatientsList}
                </div>
              ) : patientsList.items.length === 0 ? (
                <div className="text-center py-8 text-sm" style={{ color: "#555" }}>
                  No hay pacientes que coincidan
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left border-b" style={{ borderColor: "#E5E7EB", color: "#555" }}>
                        <th className="py-2 pr-2">Nombre</th>
                        <th className="py-2 pr-2">Email</th>
                        <th className="py-2 pr-2">Estado</th>
                        <th className="py-2 pr-2">Registro</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patientsList.items.map((patient) => (
                        <tr
                          key={patient._id}
                          className={`border-b cursor-pointer hover:bg-gray-50 ${
                            selectedPatient?._id === patient._id ? "bg-blue-50" : ""
                          }`}
                          style={{ borderColor: "#F3F4F6" }}
                          onClick={() => handleViewPatient(patient._id)}
                        >
                          <td className="py-2 pr-2 font-medium" style={{ color: "#1C1C1E" }}>
                            {patient.fullName}
                          </td>
                          <td className="py-2 pr-2" style={{ color: "#555" }}>
                            {patient.email}
                          </td>
                          <td className="py-2 pr-2">{getAccountStatusBadge(patient)}</td>
                          <td className="py-2 pr-2" style={{ color: "#555" }}>
                            {formatDate(patient.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex items-center justify-between mt-3 text-sm" style={{ color: "#555" }}>
                    <span>
                      Página {patientsList.page} de {patientsList.totalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        disabled={patientPage <= 1}
                        onClick={() => setPatientPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1 rounded-lg border disabled:opacity-40"
                        style={{ borderColor: "#E5E7EB" }}
                      >
                        Anterior
                      </button>
                      <button
                        disabled={patientPage >= patientsList.totalPages}
                        onClick={() => setPatientPage((p) => p + 1)}
                        className="px-3 py-1 rounded-lg border disabled:opacity-40"
                        style={{ borderColor: "#E5E7EB" }}
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Patient Detail Panel */}
          <div className="lg:col-span-1">
            {selectedPatient ? (
              <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                    Detalles del Paciente
                  </h2>
                  <button
                    onClick={() => dispatch(clearSelectedPatient())}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    ✕
                  </button>
                </div>

                {loading.fetchPatientDetail ? (
                  <div className="text-center py-8">
                    <div className="text-sm" style={{ color: "#555" }}>
                      Cargando...
                    </div>
                  </div>
                ) : error.fetchPatientDetail ? (
                  <div className="rounded-lg bg-red-50 p-4 text-sm mb-4" style={{ color: "#991b1b" }}>
                    {error.fetchPatientDetail}
                  </div>
                ) : (
                  <>
                    <h4 className="font-semibold mb-2 text-sm" style={{ color: "#1C1C1E" }}>
                      Estadísticas de citas
                    </h4>
                    <AppointmentStatsRow stats={selectedPatientStats} loading={loading.fetchPatientAppointmentStats} />

                    <div className="mb-4">
                      <h3 className="font-semibold mb-2" style={{ color: "#1C1C1E" }}>
                        {selectedPatient.fullName}
                      </h3>
                      <div className="mb-2">{getAccountStatusBadge(selectedPatient)}</div>
                      <InfoRow label="Email" value={selectedPatient.email} />
                      <InfoRow label="Documento" value={selectedPatient.documentId} />
                      <InfoRow label="Nacionalidad" value={selectedPatient.nationality} />
                      <InfoRow label="Fecha de nacimiento" value={selectedPatient.birthDate ? formatDate(selectedPatient.birthDate) : null} />
                      <InfoRow label="Género" value={selectedPatient.gender} />
                      <InfoRow label="Tipo de sangre" value={selectedPatient.bloodType} />
                      <InfoRow label="Peso" value={selectedPatient.weight ? `${selectedPatient.weight} kg` : null} />
                      <InfoRow label="Altura" value={selectedPatient.height ? `${selectedPatient.height} cm` : null} />
                      <InfoRow label="Registrado el" value={formatDate(selectedPatient.createdAt)} />
                      <InfoRow label="Doctores vinculados" value={(selectedPatient.doctors || []).length || null} />
                      {selectedPatient.isBlocked && (
                        <InfoRow label="Motivo de bloqueo" value={selectedPatient.blockedReason || "(sin especificar)"} />
                      )}
                      <ListRow label="Alergias" items={selectedPatient.allergies} />
                      <ListRow label="Vacunas" items={selectedPatient.vaccines} />
                      <ListRow label="Condiciones médicas" items={selectedPatient.medicalConditions} />
                      <ListRow label="Condiciones crónicas" items={selectedPatient.chronicConditions} />
                    </div>

                    {selectedPatient.isBlocked ? (
                      <Button
                        onClick={() => handleUnblock("patient", selectedPatient._id)}
                        variant="secondary"
                        fullWidth
                        disabled={loading.blockUser}
                      >
                        Desbloquear paciente
                      </Button>
                    ) : (
                      <Button
                        onClick={() => openBlockDialog("patient", selectedPatient._id, selectedPatient.fullName)}
                        variant="secondary"
                        fullWidth
                        className="bg-red-50 text-red-700 hover:bg-red-100"
                        disabled={loading.blockUser}
                      >
                        Bloquear paciente
                      </Button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm sticky top-24">
                <p className="text-sm text-center py-8" style={{ color: "#555" }}>
                  Selecciona un paciente para ver sus detalles
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Verify Dialog */}
      {showVerifyDialog && (
        <ConfirmDialog
          open={showVerifyDialog}
          onClose={() => setShowVerifyDialog(false)}
          onConfirm={confirmVerify}
          title={verifyAction === "approve" ? "Aprobar Verificación" : "Rechazar Verificación"}
          message={
            verifyAction === "approve"
              ? "¿Estás seguro de que deseas aprobar la verificación de este doctor?"
              : "¿Estás seguro de que deseas rechazar la verificación de este doctor?"
          }
          confirmText={verifyAction === "approve" ? "Aprobar" : "Rechazar"}
          cancelText="Cancelar"
        >
          <div className="mt-4">
            <label className="block text-sm font-medium mb-2" style={{ color: "#1C1C1E" }}>
              Notas (opcional)
            </label>
            <textarea
              value={verifyNotes}
              onChange={(e) => setVerifyNotes(e.target.value)}
              className="w-full p-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={3}
              placeholder="Agrega notas sobre tu decisión..."
            />
          </div>
        </ConfirmDialog>
      )}

      {/* Block Dialog */}
      {showBlockDialog && (
        <ConfirmDialog
          open={showBlockDialog}
          onClose={() => setShowBlockDialog(false)}
          onConfirm={confirmBlock}
          title="Bloquear usuario"
          message={`¿Estás seguro de que deseas bloquear a ${blockTarget?.name}? No podrá iniciar sesión hasta que sea desbloqueado.`}
          confirmText="Bloquear"
          cancelText="Cancelar"
        >
          <div className="mt-4">
            <label className="block text-sm font-medium mb-2" style={{ color: "#1C1C1E" }}>
              Motivo del bloqueo
            </label>
            <textarea
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="w-full p-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={3}
              placeholder="Describe el motivo del bloqueo..."
            />
          </div>
        </ConfirmDialog>
      )}

      {showDeleteDoctorDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6"
          onClick={() => !loading.deleteDoctor && setShowDeleteDoctorDialog(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-white/95 px-8 py-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-3 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
              Eliminar cuenta del médico
            </h3>
            <p className="mb-4 text-sm leading-relaxed" style={{ color: "#555" }}>
              ¿Seguro que deseas eliminar permanentemente la cuenta de{" "}
              <strong>{deleteDoctorTarget?.name}</strong>? Se borrarán su perfil, citas,
              horarios, conversaciones y documentos. Los pacientes con citas próximas
              serán notificados de la cancelación. Esta acción no se puede deshacer.
            </p>

            <label className="block text-sm font-medium mb-1" style={{ color: "#1C1C1E" }}>
              Motivo (opcional)
            </label>
            <textarea
              value={deleteDoctorReason}
              onChange={(e) => setDeleteDoctorReason(e.target.value)}
              className="w-full p-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={2}
              placeholder="Motivo (queda en el registro de cuentas cerradas)…"
            />

            <label className="block text-sm font-medium mt-3 mb-1" style={{ color: "#1C1C1E" }}>
              Tu contraseña de administrador <span style={{ color: "#B91C1C" }}>*</span>
            </label>
            <input
              type="password"
              value={deleteDoctorPassword}
              onChange={(e) => {
                setDeleteDoctorPassword(e.target.value);
                if (deleteDoctorError) setDeleteDoctorError("");
              }}
              placeholder="Contraseña"
              className="w-full p-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {deleteDoctorError ? (
              <p className="mt-2 text-sm" style={{ color: "#B91C1C" }}>{deleteDoctorError}</p>
            ) : null}

            <div className="flex gap-3 justify-end mt-6">
              <button
                onClick={() => setShowDeleteDoctorDialog(false)}
                disabled={loading.deleteDoctor}
                className="rounded-lg px-5 py-2.5 text-sm font-medium border"
                style={{ borderColor: "#CCCCCC", color: "#1C1C1E", backgroundColor: "rgba(255,255,255,0.9)" }}
              >
                Cancelar
              </button>
              <button
                onClick={confirmDeleteDoctor}
                disabled={loading.deleteDoctor}
                className="rounded-lg px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60"
                style={{ backgroundColor: "#DC2626" }}
              >
                {loading.deleteDoctor ? "Eliminando…" : "Eliminar cuenta"}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
