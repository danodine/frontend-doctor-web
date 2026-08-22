import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { Pencil, Trash2, X, ChevronDown, ChevronRight, CheckCircle, Clock, XCircle } from "lucide-react";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import TimeSelect from "../../components/ui/TimeSelect";
import { fetchDoctorMe, updateDoctorProfile, uploadDoctorProfilePhoto, fetchClinics, linkClinic, unlinkClinic, updateClinic, fetchSecretaries, linkSecretary, unlinkSecretary } from "../../redux/slices/doctorSlice";
import { changePassword, requestPasswordChangeCode, logoutUser } from "../../redux/slices/authSlice";
import api from "../../utils/axiosInstance";
import { devDelay } from "../../utils/devDelay";
import { normalizeTimeToHHmm, getProfileImageUrl, validatePasswordStrength } from "../../utils/helpers";
import Toast, { useToast } from "../../components/ui/Toast";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import SubSpecialtyManager from "../../components/SubSpecialtyManager";
import PersonalDataChangeManager from "../../components/PersonalDataChangeManager";
import { useTranslation } from "../../hooks/useTranslation";
import { isValidEmail, EMAIL_INVALID_MESSAGE, getUserFacingErrorMessage } from "../../utils/errorMessages";
import { getSpecialtyOptions, getSpecialtyLabel, SPECIALTY_CODES } from "../../constants/specialties";
import { TIMEZONES } from "../../constants/timezones";
import Documents from "./Documents";

/** Optional reason presets for account closure (stored as codes for stats). */
const DELETION_REASONS = [
  { code: "no_longer_needed", es: "Ya no lo necesito", en: "No longer need it" },
  { code: "not_satisfied", es: "No estoy satisfecho con el servicio", en: "Not satisfied with the service" },
  { code: "privacy", es: "Preocupaciones de privacidad", en: "Privacy concerns" },
  { code: "other", es: "Otro", en: "Other" },
];

/** Allowed clinic accessibility values (API keys). */
const CLINIC_ACCESSIBILITY_OPTIONS = [
  "parking",
  "accessible_parking",
  "wheelchair_ramp",
  "elevator",
  "ground_floor",
  "accessible_restroom",
  "automatic_doors",
];

/**
 * Requests the browser's own geolocation (no paid API involved — M13) and
 * reports the result via callbacks so callers can set their own lat/lng state.
 */
function requestCurrentLocation(onSuccess, onError) {
  if (!navigator.geolocation) {
    onError("Tu navegador no soporta geolocalización.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) => onSuccess(position.coords.latitude, position.coords.longitude),
    () => onError("No se pudo obtener tu ubicación. Revisa los permisos del navegador."),
    { enableHighAccuracy: true, timeout: 10000 },
  );
}

/** Normalize acceptedInsurances from API: string[] or object[] -> { name, phone?, email? }[] */
function normalizeAcceptedInsurances(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (typeof item === "string") return { name: item };
    if (item && typeof item === "object" && item !== null && "name" in item) {
      const obj = { name: String(item.name ?? "").trim() };
      if (item.phone != null && String(item.phone).trim()) obj.phone = String(item.phone).trim();
      if (item.email != null && String(item.email).trim()) obj.email = String(item.email).trim();
      return obj;
    }
    return { name: String(item ?? "") };
  });
}

function TagInput({ label, placeholder, values, onAdd, onRemove }) {
  const [value, setValue] = useState("");

  const handleAdd = () => {
    if (!value.trim()) return;
    onAdd(value.trim());
    setValue("");
  };

  return (
    <div className="space-y-2 w-full min-w-0">
      <label className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>
        {label}
      </label>
      <div className="flex gap-2 w-full min-w-0">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0 rounded-xl px-4 py-3"
          style={{
            color: "#1C1C1E",
            borderColor: "#CCCCCC",
            borderWidth: "1px",
            borderStyle: "solid",
          }}
        />
        <button
          type="button"
          onClick={handleAdd}
          className="rounded-xl px-4 py-3 font-semibold flex-shrink-0"
          style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
        >
          +
        </button>
      </div>
      <div className="flex flex-wrap gap-2 w-full min-w-0">
        {(Array.isArray(values) ? values : []).map((item, index) => {
          const display = typeof item === "string"
            ? item
            : Array.isArray(item)
              ? item.join("")
              : item && typeof item === "object" && item !== null && "name" in item
                ? item.name
                : String(item ?? "");
          return (
            <span
              key={typeof item === "string" ? item : index}
              className="rounded-full px-3 py-1 text-sm break-words"
              style={{ backgroundColor: "rgba(112, 193, 227, 0.2)", color: "#1C1C1E" }}
            >
              {display}
              <button
                type="button"
                onClick={() => onRemove(item)}
                className="ml-2"
                style={{ color: "#FF0000" }}
              >
                &times;
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function DoctorProfile() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const secretariesSectionRef = useRef(null);
  const { t, language } = useTranslation();
  const p = t.profile || {};
  const dp = t.doctorProfile || {};
  const c = t.common || {};
  const { toast, showToast, hideToast } = useToast();
  const { me, loading, saving, error, clinics, clinicsLoading, secretaries, secretariesLoading } = useSelector((s) => s.doctor);
  const authUser = useSelector((s) => s.auth.user);
  // Call both selectors UNCONDITIONALLY (a `useSelector() || useSelector()` would
  // short-circuit the second one → Rules of Hooks violation), then combine.
  const authUserType = useSelector((s) => s.auth.userType);
  const authUserTypeFromUser = useSelector((s) => s.auth.user?.type);
  const userType = authUserType || authUserTypeFromUser || authUser?.type;
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const profilePhotoInputRef = useRef(null);

  // Verify this is actually a doctor
  const isSecretary = userType === "secretary" || authUser?.type === "secretary" || authUser?.role === "secretary";
  
  
  // NOTE: do NOT early-return here for a secretary — that would put a `return`
  // before the hooks below and violate the Rules of Hooks (every hook after it
  // would be "called conditionally"). The data-loading effects already no-op for
  // a secretary, and the actual render guard lives just before the final return,
  // AFTER all hooks are declared.

  const [profession, setProfession] = useState("");
  const [phone, setPhone] = useState("");
  const [specialties, setSpecialties] = useState([]);
  const [biography, setBiography] = useState("");
  const [acceptedInsurances, setAcceptedInsurances] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  // Auto-dismiss the "Información guardada." banner after a few seconds so it
  // doesn't linger at the bottom of the page.
  useEffect(() => {
    if (!successMessage) return undefined;
    const id = setTimeout(() => setSuccessMessage(""), 3000);
    return () => clearTimeout(id);
  }, [successMessage]);
  // Pending specialty-change request (verified doctors can't change specialty
  // directly — the change waits for admin approval).
  const [pendingSpecialtyRequest, setPendingSpecialtyRequest] = useState(null);
  // A verified (active) doctor may only change specialty by submitting a
  // mandatory supporting document, held for admin approval. Unverified doctors
  // edit their specialty directly.
  const [isVerified, setIsVerified] = useState(false);
  const [specialtyDocFile, setSpecialtyDocFile] = useState(null);
  const [submittingSpecialtyChange, setSubmittingSpecialtyChange] = useState(false);
  const refreshSpecialtyRequest = useCallback(async () => {
    try {
      const res = await api.get("/doctors/me/specialty-change");
      setPendingSpecialtyRequest(res.data?.data?.request || null);
    } catch {
      /* non-fatal */
    }
  }, []);
  useEffect(() => {
    refreshSpecialtyRequest();
  }, [refreshSpecialtyRequest]);
  const cancelSpecialtyRequest = useCallback(async () => {
    try {
      await api.delete("/doctors/me/specialty-change");
      setPendingSpecialtyRequest(null);
      showToast("Solicitud de cambio de especialidad cancelada.", "success");
    } catch (err) {
      showToast(
        err?.response?.data?.message || "No se pudo cancelar la solicitud.",
        "error",
      );
    }
  }, [showToast]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChangePhase, setPasswordChangePhase] = useState("form"); // 'form' | 'code'
  const [passwordChangeCode, setPasswordChangeCode] = useState("");
  // Verified email change (GDPR Art. 16) — two phases: request code → confirm.
  const [emailPhase, setEmailPhase] = useState("form"); // 'form' | 'code'
  const [newEmail, setNewEmail] = useState("");
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const [emailChangeCode, setEmailChangeCode] = useState("");
  const [requestingEmailCode, setRequestingEmailCode] = useState(false);
  const [confirmingEmail, setConfirmingEmail] = useState(false);
  const [requestingPasswordCode, setRequestingPasswordCode] = useState(false);
  // Self-service account deletion (no admin approval). Requires password confirm.
  const [deletionLoading, setDeletionLoading] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  // Optional "why are you leaving?" captured for the admin closure log.
  const [deleteReasonCode, setDeleteReasonCode] = useState("");
  const [deleteReasonText, setDeleteReasonText] = useState("");
  const [appointmentTypes, setAppointmentTypes] = useState([]);
  const [typeName, setTypeName] = useState("");
  const [typeDuration, setTypeDuration] = useState("");
  const [typeColor, setTypeColor] = useState("#3B82F6");
  const [typeFee, setTypeFee] = useState("");
  const [typeAllowsInPerson, setTypeAllowsInPerson] = useState(true);
  const [typeAllowsVideoCall, setTypeAllowsVideoCall] = useState(false);
  const [showAddAppointmentType, setShowAddAppointmentType] = useState(false);
  const [editingAppointmentType, setEditingAppointmentType] = useState(null);
  const [typesLoading, setTypesLoading] = useState(false);
  const [typesError, setTypesError] = useState("");
  const [showAddInsurance, setShowAddInsurance] = useState(false);
  const [newInsuranceName, setNewInsuranceName] = useState("");
  const [newInsurancePhone, setNewInsurancePhone] = useState("");
  const [newInsuranceEmail, setNewInsuranceEmail] = useState("");
  const [showAddLanguage, setShowAddLanguage] = useState(false);
  const [newLanguageName, setNewLanguageName] = useState("");
  const [editingLanguage, setEditingLanguage] = useState(null);
  const [editingInsurance, setEditingInsurance] = useState(null);
  const [showCreateClinic, setShowCreateClinic] = useState(false);
  const [clinicName, setClinicName] = useState("");
  const [clinicEmail, setClinicEmail] = useState("");
  const [clinicPassword, setClinicPassword] = useState("");
  const [clinicPasswordConfirm, setClinicPasswordConfirm] = useState("");
  const [clinicPhone, setClinicPhone] = useState("");
  const [clinicGoogleMapsLink, setClinicGoogleMapsLink] = useState("");
  const [clinicLocationReference, setClinicLocationReference] = useState("");
  const [clinicTimezone, setClinicTimezone] = useState("");
  const [clinicAccessibility, setClinicAccessibility] = useState([]);
  const [clinicLatitude, setClinicLatitude] = useState(null);
  const [clinicLongitude, setClinicLongitude] = useState(null);
  const [creatingClinic, setCreatingClinic] = useState(false);
  const [vacations, setVacations] = useState([]);
  const [vacationsLoading, setVacationsLoading] = useState(false);
  const [vacationsError, setVacationsError] = useState("");
  const [showVacationForm, setShowVacationForm] = useState(false);
  const [vacationStartDate, setVacationStartDate] = useState("");
  const [vacationEndDate, setVacationEndDate] = useState("");
  const [vacationReason, setVacationReason] = useState("");
  const [creatingVacation, setCreatingVacation] = useState(false);
  const [secretaryEmail, setSecretaryEmail] = useState("");
  const [linkingSecretary, setLinkingSecretary] = useState(false);
  const [secretaryLinkRequests, setSecretaryLinkRequests] = useState([]);
  const [secretaryLinkRequestsLoading, setSecretaryLinkRequestsLoading] = useState(false);
  const [secretaryLinkActionId, setSecretaryLinkActionId] = useState(null); // requestId being accepted/rejected
  const [schedules, setSchedules] = useState([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);
  const [schedulesError, setSchedulesError] = useState("");
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleForClinicId, setScheduleForClinicId] = useState(null); // when adding a schedule, which clinic (uses clinic-scoped API)
  const [editingSchedule, setEditingSchedule] = useState(null); // schedule being edited or null
  const [scheduleWeekdays, setScheduleWeekdays] = useState([]); // Array of selected weekdays
  const [scheduleStartTime, setScheduleStartTime] = useState("");
  const [scheduleEndTime, setScheduleEndTime] = useState("");
  const [scheduleClinicId, setScheduleClinicId] = useState("");
  // Only the setter is used (the value is never read), so omit the value binding.
  const [, setScheduleLocationId] = useState("");
  const [creatingSchedule, setCreatingSchedule] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState(null); // 'pending' | 'approved' | 'rejected' from me or /doctors/me/documents
  const [verificationNotes, setVerificationNotes] = useState(""); // admin notes when rejected (if API provides)
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [editingClinic, setEditingClinic] = useState(null); // clinic for detail/edit modal
  const [editClinicName, setEditClinicName] = useState("");
  const [editClinicPhone, setEditClinicPhone] = useState("");
  const [editClinicGoogleMapsLink, setEditClinicGoogleMapsLink] = useState("");
  const [editClinicLocationReference, setEditClinicLocationReference] = useState("");
  const [editClinicTimezone, setEditClinicTimezone] = useState("");
  const [editClinicAccessibility, setEditClinicAccessibility] = useState([]);
  const [editClinicLatitude, setEditClinicLatitude] = useState(null);
  const [editClinicLongitude, setEditClinicLongitude] = useState(null);
  const [savingClinic, setSavingClinic] = useState(false);
  const [missingFields, setMissingFields] = useState(new Set());
  const initialFormRef = useRef(null);
  const [collapsedScheduleClinicIds, setCollapsedScheduleClinicIds] = useState(() => new Set());
  const toggleSchedulesExpanded = useCallback((clinicId) => {
    setCollapsedScheduleClinicIds((prev) => {
      const next = new Set(prev);
      if (next.has(clinicId)) next.delete(clinicId);
      else next.add(clinicId);
      return next;
    });
  }, []);

  const currentDoctorId = me?._id;
  const canEditClinic = useCallback((clinic) => {
    if (!clinic || !currentDoctorId) return false;
    const creatorId = clinic.createdByDoctor?._id ?? clinic.createdByDoctor;
    return creatorId === currentDoctorId;
  }, [currentDoctorId]);

  useEffect(() => {
    if (!editingClinic) return;
    if (canEditClinic(editingClinic)) {
      setEditClinicName(editingClinic.name ?? "");
      setEditClinicPhone(editingClinic.phone ?? "");
      setEditClinicGoogleMapsLink(editingClinic.googleMapsLink ?? "");
      setEditClinicLocationReference(editingClinic.locationReference ?? "");
      setEditClinicTimezone(editingClinic.timezone ?? "");
      setEditClinicAccessibility(Array.isArray(editingClinic.accessibility) ? [...editingClinic.accessibility] : []);
      const coords = editingClinic.location?.coordinates;
      setEditClinicLongitude(Array.isArray(coords) ? coords[0] : null);
      setEditClinicLatitude(Array.isArray(coords) ? coords[1] : null);
    }
  }, [editingClinic, canEditClinic]);

  const loadVacations = useCallback(async () => {
    // Only load vacations if user is a doctor
    if (isSecretary) {
      return;
    }
    
    setVacationsLoading(true);
    setVacationsError("");
    try {
      await devDelay();
      const { data } = await api.get("/vacations/me");
      const list = data?.data?.vacations || data?.vacations || data?.data || data || [];
      setVacations(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("[DoctorProfile] Error loading vacations:", err);
      setVacationsError(err?.response?.data?.message || "No se pudieron cargar las vacaciones");
    } finally {
      setVacationsLoading(false);
    }
  }, [isSecretary]);

  const loadSchedules = useCallback(async () => {
    // Only load schedules if user is a doctor
    if (isSecretary) {
      return;
    }
    
    setSchedulesLoading(true);
    setSchedulesError("");
    try {
      await devDelay();
      const { data } = await api.get("/schedules/me");
      const list = data?.data?.schedules || data?.schedules || data?.data || data || [];
      setSchedules(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("[DoctorProfile] Error loading schedules:", err);
      setSchedulesError(err?.response?.data?.message || "No se pudieron cargar los horarios");
    } finally {
      setSchedulesLoading(false);
    }
  }, [isSecretary]);

  useEffect(() => {
    // Only make API calls if user is a doctor
    if (isSecretary) {
      return;
    }
    
    if (!me) dispatch(fetchDoctorMe());
    dispatch(fetchClinics());
    dispatch(fetchSecretaries());
    loadVacations();
    loadSchedules();
  }, [dispatch, me, loadVacations, loadSchedules, isSecretary]);

  const fetchSecretaryLinkRequests = useCallback(() => {
    if (isSecretary) return;
    setSecretaryLinkRequestsLoading(true);
    api
      .get("/doctors/me/secretary-link-requests")
      .then(({ data }) => {
        const list = data?.data?.linkRequests || data?.linkRequests || [];
        setSecretaryLinkRequests(Array.isArray(list) ? list : []);
      })
      .catch(() => setSecretaryLinkRequests([]))
      .finally(() => setSecretaryLinkRequestsLoading(false));
  }, [isSecretary]);

  useEffect(() => {
    if (!isSecretary && me) fetchSecretaryLinkRequests();
  }, [isSecretary, me, fetchSecretaryLinkRequests]);

  useEffect(() => {
    if (location.hash !== "#secretaries" || isSecretary) return;
    const el = secretariesSectionRef.current;
    if (!el) return;
    const t = setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => clearTimeout(t);
  }, [location.hash, isSecretary]);

  useEffect(() => {
    // Only make API calls if user is a doctor
    if (isSecretary) {
      return;
    }
    
    const loadTypes = async () => {
      setTypesLoading(true);
      setTypesError("");
      try {
        await devDelay();
        const { data } = await api.get("/appointment-types/me");
        const list =
          data?.data?.appointmentTypes ||
          data?.appointmentTypes ||
          (Array.isArray(data?.data) ? data.data : null) ||
          (Array.isArray(data) ? data : null) ||
          [];
        setAppointmentTypes(Array.isArray(list) ? list : []);
      } catch (err) {
        console.error("[DoctorProfile] Error loading appointment types:", err);
        setTypesError(
          err?.response?.data?.message || "No se pudieron cargar los tipos de cita"
        );
        setAppointmentTypes([]);
      } finally {
        setTypesLoading(false);
      }
    };
    loadTypes();
  }, [isSecretary]);

  useEffect(() => {
    if (!me) return;
    const profile = me?.profile || me;
    setIsVerified(!!profile?.isVerified);
    setProfession(profile?.profession || "");
    setPhone(profile?.phone || "");
    setSpecialties(profile?.specialties || []);
    setBiography(profile?.biography || "");
    setAcceptedInsurances(normalizeAcceptedInsurances(profile?.acceptedInsurances));
    setLanguages(profile?.languages || []);
    const normalized = normalizeAcceptedInsurances(profile?.acceptedInsurances);
    initialFormRef.current = {
      profession: profile?.profession || "",
      phone: profile?.phone || "",
      specialties: profile?.specialties || [],
      biography: profile?.biography || "",
      acceptedInsurances: normalized,
      languages: profile?.languages || [],
    };
    // Verification status: use from me if present, otherwise fetch from documents endpoint
    const fromMe = me.verificationStatus ?? (me.isVerified ? "approved" : null);
    if (fromMe) {
      setVerificationStatus(fromMe);
      setVerificationNotes(me.verificationNotes ?? "");
      return;
    }
    api.get("/doctors/me/documents")
      .then(({ data }) => {
        const d = data?.data;
        const status = d?.verificationStatus ?? (d?.isVerified ? "approved" : null);
        setVerificationStatus(status || "pending");
        setVerificationNotes(d?.verificationNotes ?? me?.verificationNotes ?? "");
      })
      .catch(() => setVerificationStatus(null));
  }, [me]);

  // Close the edit modal WITHOUT saving: revert every edited field back to the
  // last saved snapshot so an abandoned change (e.g. specialty) doesn't linger
  // in the displayed profile until the page is remounted.
  const closeEditModal = useCallback(() => {
    const init = initialFormRef.current;
    if (init) {
      setProfession(init.profession || "");
      setPhone(init.phone || "");
      setSpecialties(init.specialties || []);
      setBiography(init.biography || "");
      setAcceptedInsurances(init.acceptedInsurances || []);
      setLanguages(init.languages || []);
    }
    setSpecialtyDocFile(null);
    setMissingFields(new Set());
    setEditingProfile(false);
  }, []);

  const getMissingFieldsForModal = useCallback(() => {
    const missing = new Set();
    if (!profession.trim()) missing.add("profession");
    if (!biography.trim()) missing.add("biography");
    if (languages.length === 0) missing.add("languages");
    return missing;
  }, [profession, biography, languages]);

  const missingInAvatar = useMemo(() => {
    const list = [];
    if (!profession.trim()) list.push("Especialidad");
    if (!biography.trim()) list.push("Biografía");
    if (languages.length === 0) list.push("Idiomas");
    if (appointmentTypes.length === 0) list.push("Tipos de cita");
    if (schedules.length === 0) list.push("Horarios de trabajo");
    return list;
  }, [profession, biography, languages, appointmentTypes.length, schedules.length]);

  // Group schedules by clinic for per-clinic display (backend: schedule.clinic required)
  const schedulesByClinic = useMemo(() => {
    const by = {};
    schedules.forEach((s) => {
      const cid = s.clinic?._id || s.clinic || "none";
      if (!by[cid]) by[cid] = [];
      by[cid].push(s);
    });
    return by;
  }, [schedules]);

  const hasUnsavedChanges = useMemo(() => {
    const init = initialFormRef.current;
    if (!init) return false;
    return (
      profession !== init.profession ||
      phone !== init.phone ||
      JSON.stringify(specialties) !== JSON.stringify(init.specialties) ||
      biography !== init.biography ||
      JSON.stringify(acceptedInsurances) !== JSON.stringify(init.acceptedInsurances) ||
      JSON.stringify(languages) !== JSON.stringify(init.languages)
    );
  }, [profession, phone, specialties, biography, acceptedInsurances, languages]);

  const buildProfilePayload = useCallback(() => ({
    profession: profession.trim(),
    phone: phone.trim(),
    specialties,
    biography: biography.trim(),
    acceptedInsurances: acceptedInsurances
      .filter((x) => x && x.name && String(x.name).trim())
      .map((x) => ({
        name: String(x.name).trim(),
        ...(x.phone && { phone: String(x.phone).trim() }),
        ...(x.email && { email: String(x.email).trim() }),
      })),
    languages,
  }), [profession, phone, specialties, biography, acceptedInsurances, languages]);

  const saveProfile = useCallback(async () => {
    setMissingFields(new Set());
    setFormError("");
    setSuccessMessage("");
    const missing = getMissingFieldsForModal();
    if (missing.size > 0) {
      setMissingFields(missing);
      const labels = {
        profession: "Especialidad",
        biography: "Biografía",
        languages: "Idiomas",
      };
      const list = [...missing].map((k) => labels[k] || k).join(", ");
      showToast("Completa los campos del formulario: " + list, "error");
      return Promise.reject(new Error("validation"));
    }
    const savedProfession = initialFormRef.current?.profession || "";
    const professionChanged = profession.trim() !== savedProfession;
    // A verified (active) doctor's specialty change must go through the dedicated
    // endpoint WITH a mandatory supporting document — it cannot ride the normal
    // profile PATCH (the backend rejects a bare profession change for them).
    const needsSpecialtyChangeFlow = isVerified && professionChanged;

    if (needsSpecialtyChangeFlow) {
      if (pendingSpecialtyRequest) {
        showToast(
          "Ya tienes una solicitud de cambio de especialidad pendiente. Cancélala antes de solicitar otra.",
          "error",
        );
        return Promise.reject(new Error("pending"));
      }
      if (!specialtyDocFile) {
        setMissingFields(new Set(["specialtyDoc"]));
        showToast(
          "Adjunta el documento (PDF) que acredita la nueva especialidad.",
          "error",
        );
        return Promise.reject(new Error("doc-required"));
      }
      if (specialtyDocFile.type !== "application/pdf") {
        showToast("El documento debe ser un archivo PDF.", "error");
        return Promise.reject(new Error("pdf"));
      }
    }

    // Save the rest of the profile. For the specialty-change flow, keep the
    // profession UNCHANGED in this payload so the backend accepts it; the actual
    // change is submitted separately below.
    const payload = buildProfilePayload();
    if (needsSpecialtyChangeFlow) payload.profession = savedProfession;
    try {
      await dispatch(updateDoctorProfile(payload)).unwrap();
    } catch (err) {
      const msg = typeof err === "string" ? err : getUserFacingErrorMessage(err, "No se pudo guardar el perfil.");
      showToast(msg, "error");
      throw err;
    }

    if (needsSpecialtyChangeFlow) {
      setSubmittingSpecialtyChange(true);
      try {
        const fd = new FormData();
        fd.append("requestedProfession", profession.trim());
        fd.append("document", specialtyDocFile);
        await api.post("/doctors/me/specialty-change", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } catch (err) {
        const msg =
          err?.response?.data?.message ||
          "No se pudo enviar la solicitud de cambio de especialidad.";
        showToast(msg, "error");
        setProfession(savedProfession); // revert; the change was not saved
        setSubmittingSpecialtyChange(false);
        throw err;
      }
      setSubmittingSpecialtyChange(false);
      setSpecialtyDocFile(null);
      setProfession(savedProfession); // show current specialty until admin approves
      await refreshSpecialtyRequest();
      if (initialFormRef.current) {
        initialFormRef.current = {
          ...initialFormRef.current,
          specialties, biography, acceptedInsurances, languages, phone,
        };
      }
      setSuccessMessage("Tu cambio de especialidad quedó pendiente de aprobación del administrador.");
      showToast("Cambio de especialidad enviado para aprobación del administrador.", "success");
      setEditingProfile(false);
      return Promise.resolve();
    }

    setSuccessMessage("Información guardada.");
    showToast("Información guardada.", "success");
    if (initialFormRef.current) {
      initialFormRef.current = {
        profession, phone, specialties, biography, acceptedInsurances, languages,
      };
    }
    setEditingProfile(false);
    return Promise.resolve();
  }, [buildProfilePayload, dispatch, getMissingFieldsForModal, showToast, refreshSpecialtyRequest, isVerified, pendingSpecialtyRequest, specialtyDocFile, profession, phone, specialties, biography, acceptedInsurances, languages]);

  const handleRequestPasswordChangeCode = useCallback(async () => {
    if (!currentPassword || !newPassword) {
      showToast("Revisa los campos de contraseña.", "error");
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      showToast(strength.message, "error");
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      showToast("Las contraseñas no coinciden.", "error");
      return;
    }
    setRequestingPasswordCode(true);
    try {
      await dispatch(requestPasswordChangeCode({ passwordCurrent: currentPassword })).unwrap();
      setPasswordChangePhase("code");
      showToast("Código de confirmación enviado a tu correo.", "success");
    } catch (err) {
      const msg = typeof err === "string" ? err : err?.message;
      showToast(msg || "No se pudo enviar el código.", "error");
    } finally {
      setRequestingPasswordCode(false);
    }
  }, [currentPassword, newPassword, newPasswordConfirm, dispatch, showToast]);

  const handleConfirmPasswordChange = useCallback(async () => {
    if (!passwordChangeCode) {
      showToast("Ingresa el código que recibiste por correo.", "error");
      return;
    }
    setChangingPassword(true);
    try {
      await dispatch(
        changePassword({
          code: passwordChangeCode,
          password: newPassword,
          passwordConfirm: newPasswordConfirm,
        }),
      ).unwrap();
      setCurrentPassword("");
      setNewPassword("");
      setNewPasswordConfirm("");
      setPasswordChangeCode("");
      setPasswordChangePhase("form");
      showToast("Contraseña actualizada correctamente.", "success");
    } catch (err) {
      const msg = typeof err === "string" ? err : err?.message;
      showToast(msg || "No se pudo cambiar la contraseña.", "error");
    } finally {
      setChangingPassword(false);
    }
  }, [passwordChangeCode, newPassword, newPasswordConfirm, dispatch, showToast]);

  // Verified email change — step 1: send a 6-digit code to the NEW address.
  const handleRequestEmailChangeCode = useCallback(async () => {
    if (!newEmail.trim() || !emailChangePassword) {
      showToast("Ingresa el nuevo correo y tu contraseña.", "error");
      return;
    }
    setRequestingEmailCode(true);
    try {
      await api.post("/auth/doctor/changeEmail/request-code", {
        newEmail: newEmail.trim(),
        password: emailChangePassword,
      });
      setEmailPhase("code");
      showToast("Código enviado a tu nuevo correo.", "success");
    } catch (err) {
      showToast(err?.response?.data?.message || "No se pudo enviar el código.", "error");
    } finally {
      setRequestingEmailCode(false);
    }
  }, [newEmail, emailChangePassword, showToast]);

  // Step 2: confirm with the code → email switches.
  const handleConfirmEmailChange = useCallback(async () => {
    if (!emailChangeCode.trim()) {
      showToast("Ingresa el código de confirmación.", "error");
      return;
    }
    setConfirmingEmail(true);
    try {
      await api.patch("/auth/doctor/changeEmail", { code: emailChangeCode.trim() });
      setEmailPhase("form");
      setNewEmail("");
      setEmailChangePassword("");
      setEmailChangeCode("");
      await dispatch(fetchDoctorMe()); // refresh so the new email shows
      showToast("Tu correo se actualizó correctamente.", "success");
    } catch (err) {
      showToast(err?.response?.data?.message || "No se pudo confirmar el cambio.", "error");
    } finally {
      setConfirmingEmail(false);
    }
  }, [emailChangeCode, dispatch, showToast]);

  // Self-service account deletion: hard-deletes the account immediately (no
  // admin approval), then signs the doctor out and returns them to login.
  const deleteAccount = useCallback(async (password) => {
    if (!password || !password.trim()) {
      setDeleteError(
        language === "en"
          ? "Enter your password to confirm."
          : "Ingresa tu contraseña para confirmar.",
      );
      return;
    }
    setDeletionLoading(true);
    setDeleteError("");
    try {
      await api.delete("/doctors/me", {
        data: {
          password,
          reasonCode: deleteReasonCode || undefined,
          reasonText: deleteReasonText.trim() || undefined,
        },
      });
      setConfirmDialog(null);
      setDeletePassword("");
      setDeleteReasonCode("");
      setDeleteReasonText("");
      showToast("Tu cuenta ha sido eliminada.", "success");
      await dispatch(logoutUser());
      navigate("/login", { replace: true });
    } catch (err) {
      setDeleteError(
        err?.response?.data?.message || "No se pudo eliminar la cuenta.",
      );
      setDeletionLoading(false);
    }
  }, [dispatch, navigate, showToast, language, deleteReasonCode, deleteReasonText]);

  const handleDeleteAccount = useCallback(() => {
    setDeletePassword("");
    setDeleteError("");
    setDeleteReasonCode("");
    setDeleteReasonText("");
    setConfirmDialog({
      requiresPassword: true,
      message:
        "¿Estás seguro de eliminar tu cuenta? Esta acción es permanente. Se perderán todos tus datos, incluidas tus citas agendadas, y no se puede deshacer. Los pacientes con citas próximas serán notificados de la cancelación. Ingresa tu contraseña para confirmar.",
      onClose: () => { setConfirmDialog(null); setDeletePassword(""); setDeleteError(""); setDeleteReasonCode(""); setDeleteReasonText(""); },
    });
  }, []);

  // GDPR Art. 15/20 — download a machine-readable JSON of all my data.
  const [exportingData, setExportingData] = useState(false);
  const handleExportData = useCallback(async () => {
    setExportingData(true);
    try {
      const res = await api.get("/doctors/me/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `heidoctor-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showToast("Descarga iniciada.", "success");
    } catch {
      showToast("No se pudieron exportar tus datos.", "error");
    } finally {
      setExportingData(false);
    }
  }, [showToast]);

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    saveProfile();
  };

  // Note: useBlocker (in-app navigation guard) requires a data router (createBrowserRouter).
  // This app uses BrowserRouter, so we only protect against tab/window close via beforeunload below.

  useEffect(() => {
    if (typeof window !== "undefined") {
      const onBeforeUnload = (e) => {
        if (hasUnsavedChanges) {
          e.preventDefault();
        }
      };
      window.addEventListener("beforeunload", onBeforeUnload);
      return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }
  }, [hasUnsavedChanges]);

  const createAppointmentType = async (payload) => {
    setTypesLoading(true);
    setTypesError("");
    try {
      const { data } = await api.post("/appointment-types/me", payload);
      const created =
        data?.data?.appointmentType ||
        data?.appointmentType ||
        data?.data ||
        data;
      const reactivated = data?.data?.reactivated ?? data?.reactivated ?? false;
      if (created) {
        setAppointmentTypes((prev) => {
          const byId = prev.findIndex((t) => t._id === created._id);
          if (byId >= 0) {
            const next = [...prev];
            next[byId] = { ...next[byId], ...created };
            return next;
          }
          return [...prev, created];
        });
        if (reactivated && showToast) {
          showToast(dp.typeReactivated ?? "Tipo de cita reactivado.", "success");
        }
      }
      return true;
    } catch (err) {
      setTypesError(
        err?.response?.data?.message || "No se pudo crear el tipo de cita"
      );
      return false;
    } finally {
      setTypesLoading(false);
    }
  };

  const updateAppointmentType = async (id, payload) => {
    setTypesLoading(true);
    setTypesError("");
    try {
      const { data } = await api.patch(`/appointment-types/me/${id}`, payload);
      const updated =
        data?.data?.appointmentType ||
        data?.appointmentType ||
        data?.data ||
        data;
      if (updated) {
        setAppointmentTypes((prev) =>
          prev.map((t) => (t._id === id ? { ...t, ...updated } : t))
        );
      }
      return true;
    } catch (err) {
      setTypesError(
        err?.response?.data?.message || "No se pudo actualizar el tipo de cita"
      );
      return false;
    } finally {
      setTypesLoading(false);
    }
  };

  const deleteAppointmentType = async (id) => {
    setTypesLoading(true);
    setTypesError("");
    try {
      await api.delete(`/appointment-types/me/${id}`);
      setAppointmentTypes((prev) => prev.filter((t) => t._id !== id));
      return true;
    } catch (err) {
      setTypesError(
        err?.response?.data?.message || "No se pudo eliminar el tipo de cita"
      );
      return false;
    } finally {
      setTypesLoading(false);
    }
  };

  const handleSaveAppointmentType = async (e) => {
    e?.preventDefault?.();
    if (!typeName.trim() || !typeDuration) {
      setTypesError("Ingresa el nombre y la duración del tipo de cita.");
      return;
    }
    if (!typeAllowsInPerson && !typeAllowsVideoCall) {
      setTypesError("Selecciona al menos una modalidad: consultorio o video llamada.");
      return;
    }
    const payload = {
      name: typeName.trim(),
      defaultDurationMinutes: Number(typeDuration),
      color: typeColor || undefined,
      fee: typeFee !== "" && !Number.isNaN(Number(typeFee)) ? Number(typeFee) : undefined,
      allowsInPerson: typeAllowsInPerson,
      allowsVideoCall: typeAllowsVideoCall,
    };
    if (editingAppointmentType?._id) {
      const ok = await updateAppointmentType(editingAppointmentType._id, payload);
      if (ok) {
        setTypeName("");
        setTypeDuration("");
        setTypeColor("#3B82F6");
        setTypeFee("");
        setTypeAllowsInPerson(true);
        setTypeAllowsVideoCall(false);
        setEditingAppointmentType(null);
        setShowAddAppointmentType(false);
        setTypesError("");
      }
    } else {
      const ok = await createAppointmentType(payload);
      if (ok) {
        setTypeName("");
        setTypeDuration("");
        setTypeColor("#3B82F6");
        setTypeFee("");
        setTypeAllowsInPerson(true);
        setTypeAllowsVideoCall(false);
        setShowAddAppointmentType(false);
        setTypesError("");
      }
    }
  };

  const handleCreateDefaults = async () => {
    const existing = new Set(
      appointmentTypes.map((t) => (t?.name || "").toLowerCase())
    );
    const defaults = [
      { name: "Consulta inicial", defaultDurationMinutes: 45, color: "#3B82F6", fee: 0 },
      { name: "Seguimiento", defaultDurationMinutes: 30, color: "#10B981", fee: 0 },
      { name: "Control", defaultDurationMinutes: 20, color: "#F59E0B", fee: 0 },
    ].filter((t) => !existing.has(t.name.toLowerCase()));

    for (const t of defaults) {
      await createAppointmentType(t);
    }
  };

  const displayName = me?.fullName || authUser?.fullName || me?.name || authUser?.name || "Doctor";
  const displayEmail = me?.email || authUser?.email || "";
  const displayPhone = me?.phone || me?.profile?.phone || authUser?.phone || "";

  const avatarInitials = (() => {
    const name = (displayName || "").trim();
    if (!name) return "D";
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    return name.charAt(0).toUpperCase();
  })();

  const CardLoading = ({ label }) => (
    <div className="flex flex-col items-center justify-center py-8 gap-3">
      <div className="w-10 h-10 rounded-full border-4 border-gray-200 border-t-[#70C1E3] animate-spin" aria-hidden />
      <p className="text-sm" style={{ color: "#555" }}>{label}</p>
    </div>
  );

  if (loading && !me) {
    return (
      <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-4 border-gray-200 border-t-[#70C1E3] animate-spin" aria-hidden />
          <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>{p.loadingProfile}</p>
        </div>
      </div>
    );
  }

  // Defensive render guard (AFTER all hooks): a secretary should never reach the
  // doctor profile — routing prevents it, but if it happens, show an error
  // instead of the doctor UI. Placed here so hook order is always stable.
  if (isSecretary) {
    console.warn("[DoctorProfile] Rendered for a secretary — this should not happen.");
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-sm" style={{ color: "#FF0000" }}>
          Error: {p.doctorOnlyError}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
      <div className="sticky top-0 z-10 mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {dp.title}
        </h1>
      </div>

      {/* Profile picture + doctor info card */}
      <div className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full mb-6 flex flex-col sm:flex-row gap-4 items-start">
        <input
          ref={profilePhotoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setUploadingPhoto(true);
            try {
              await dispatch(uploadDoctorProfilePhoto(file)).unwrap();
              showToast(dp.profilePhotoUpdated ?? "Foto actualizada.", "success");
            } catch (err) {
              showToast(err ?? "No se pudo subir la foto.", "error");
            } finally {
              setUploadingPhoto(false);
            }
          }}
        />
        <button
          type="button"
          onClick={() => profilePhotoInputRef.current?.click()}
          disabled={uploadingPhoto}
          className="flex-shrink-0 w-24 h-24 rounded-full flex items-center justify-center text-2xl font-bold overflow-hidden relative focus:outline-none focus:ring-2 focus:ring-[#70C1E3] focus:ring-offset-2 disabled:opacity-70"
          style={{
            backgroundColor: "rgba(112, 193, 227, 0.3)",
            color: "#1C1C1E",
            border: "2px solid rgba(112, 193, 227, 0.4)",
            boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.5)",
          }}
          aria-label={dp.uploadPhoto ?? "Subir foto"}
        >
          {(() => {
            const src = getProfileImageUrl(me?.profileImageUrl ?? me?.profile?.profileImageUrl ?? me?.profile?.photo ?? me?.photo ?? authUser?.profileImageUrl ?? authUser?.photo ?? authUser?.profile?.profileImageUrl ?? authUser?.profile?.photo);
            return src ? <img src={src} alt="" className="w-full h-full object-cover" /> : avatarInitials;
          })()}
          {uploadingPhoto && (
            <span className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
              <span className="w-8 h-8 rounded-full border-2 border-white border-t-transparent animate-spin" aria-hidden />
            </span>
          )}
        </button>
        <div className="flex-1 min-w-0 rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4" style={{ borderColor: "#E5E7EB" }}>
          <div className="text-sm space-y-3 min-w-0">
            <div>
              <p className="font-semibold text-base" style={{ color: "#1C1C1E" }}>{displayName}</p>
              {displayEmail && <p className="truncate" style={{ color: "#555" }}>{displayEmail}</p>}
              {displayPhone && <p style={{ color: "#555" }}>{displayPhone}</p>}
            </div>
            {verificationStatus != null && (
              <div className="flex items-center gap-2">
                <p className="text-xs font-bold uppercase tracking-wide mb-0.5 shrink-0" style={{ color: "#6B7280" }}>{dp.verificationStatus}</p>
                <button
                  type="button"
                  onClick={() => setShowVerificationModal(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#70C1E3]"
                  style={{
                    backgroundColor:
                      verificationStatus === "approved"
                        ? "rgba(34, 197, 94, 0.15)"
                        : verificationStatus === "rejected"
                        ? "rgba(239, 68, 68, 0.15)"
                        : "rgba(245, 158, 11, 0.2)",
                    color:
                      verificationStatus === "approved"
                        ? "#15803d"
                        : verificationStatus === "rejected"
                        ? "#b91c1c"
                        : "#b45309",
                  }}
                  aria-label={dp.verificationStatus}
                >
                  {verificationStatus === "approved" && <CheckCircle className="w-3.5 h-3.5" />}
                  {verificationStatus === "pending" && <Clock className="w-3.5 h-3.5" />}
                  {verificationStatus === "rejected" && <XCircle className="w-3.5 h-3.5" />}
                  {verificationStatus === "approved"
                    ? (dp.verificationApproved ?? "Verificado")
                    : verificationStatus === "rejected"
                    ? (dp.verificationRejected ?? "Rechazado")
                    : (dp.verificationPending ?? "Pendiente de revisión")}
                </button>
              </div>
            )}
            <div>
              <p className="text-xs font-bold uppercase tracking-wide mb-0.5" style={{ color: "#6B7280" }}>{dp.specialty}</p>
              {profession ? (
                <p className="font-normal" style={{ color: "#1C1C1E" }}>{getSpecialtyLabel(profession, language)}</p>
              ) : (
                <p className="text-sm font-medium" style={{ color: "#B91C1C" }}>{dp.needsComplete}</p>
              )}
              {pendingSpecialtyRequest && (
                <p className="mt-1 text-sm" style={{ color: "#92400E" }}>
                  {language === "en" ? "Change to" : "Cambio a"}{" "}
                  <strong>{getSpecialtyLabel(pendingSpecialtyRequest.requestedProfession, language)}</strong>{" "}
                  {language === "en"
                    ? "pending approval by an administrator."
                    : "pendiente de aprobación por un administrador."}
                </p>
              )}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide mb-0.5" style={{ color: "#6B7280" }}>{dp.biography}</p>
              {biography ? (
                <p className="line-clamp-2 text-sm" style={{ color: "#555" }}>{biography}</p>
              ) : (
                <p className="text-sm font-medium" style={{ color: "#B91C1C" }}>{dp.needsComplete}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-0.5" style={{ color: "#6B7280" }}>{dp.subSpecialties}</p>
                {(() => {
                  // APPROVED sub-specialties (the list patients see). Was
                  // mistakenly showing `specialties` before.
                  const subs = (me?.profile || me)?.subSpecialties || [];
                  return subs.length > 0 ? (
                    <p className="text-sm font-normal" style={{ color: "#1C1C1E" }}>{subs.join(", ")}</p>
                  ) : (
                    <p className="text-sm" style={{ color: "#6B7280" }}>{dp.optional}</p>
                  );
                })()}
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-0.5" style={{ color: "#6B7280" }}>{dp.languages}</p>
                {languages?.length > 0 ? (
                  <p className="text-sm font-normal" style={{ color: "#1C1C1E" }}>{languages.join(", ")}</p>
                ) : (
                  <p className="text-sm font-medium" style={{ color: "#B91C1C" }}>{dp.needsComplete}</p>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 flex-shrink-0">
            {missingInAvatar.length > 0 && (
              <p className="text-xs font-medium text-right" style={{ color: "#B91C1C" }}>
                {dp.missing} {missingInAvatar.join(", ")}
              </p>
            )}
            <Button type="button" variant="secondary" onClick={() => setEditingProfile(true)} className="flex-shrink-0">
              {dp.edit}
            </Button>
          </div>
        </div>
      </div>

      {/* Verification status modal */}
      {showVerificationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6" onClick={() => setShowVerificationModal(false)}>
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                {dp.verificationModalTitle ?? "Estado de verificación"}
              </h2>
              <button
                type="button"
                onClick={() => setShowVerificationModal(false)}
                className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label={c.close ?? "Cerrar"}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm mb-5" style={{ color: "#374151" }}>
              {verificationStatus === "approved"
                ? (dp.verificationMessageApproved ?? "Tu perfil está verificado. Puedes ver y gestionar tus documentos en la pestaña Documentos.")
                : verificationStatus === "rejected"
                ? (dp.verificationMessageRejected ?? "Tu verificación fue rechazada. Puedes subir nuevos documentos o revisar los existentes en la pestaña Documentos.")
                : (dp.verificationMessagePending ?? "Tus documentos están en revisión. Sube o revisa tus documentos en la pestaña Documentos para completar la verificación.")}
            </p>
            {verificationStatus === "rejected" && verificationNotes && (
              <div className="mb-5 p-3 rounded-lg text-sm" style={{ backgroundColor: "#FEF2F2", color: "#991B1B" }}>
                {verificationNotes}
              </div>
            )}
            <Button
              type="button"
              onClick={() => {
                setShowVerificationModal(false);
                navigate("/documentos");
              }}
              className="w-full"
              style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
            >
              {verificationStatus === "approved"
                ? (dp.viewDocuments ?? "Ver Documentos")
                : (dp.goToDocuments ?? "Ir a Documentos")}
            </Button>
          </div>
        </div>
      )}

      {/* Edit profile modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={closeEditModal}>
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-white px-8 py-12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-6">
              <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>{dp.editProfile}</h2>
              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label={dp.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form id="profile-form" onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-3 sm:space-y-4 w-full">
                <div>
                  <label className="text-sm font-semibold" style={{ color: !profession.trim() ? "#B91C1C" : "#1C1C1E" }}>
                    {dp.specialty} <span style={{ color: "#B91C1C" }}>*</span>
                  </label>
                  <select
                    value={profession}
                    onChange={(e) => setProfession(e.target.value)}
                    disabled={isVerified && !!pendingSpecialtyRequest}
                    className="mt-2 w-full rounded-xl px-4 py-3"
                    style={{
                      color: "#1C1C1E",
                      borderColor: (missingFields.has("profession") || !profession.trim()) ? "#DC2626" : "#CCCCCC",
                      borderWidth: "1px",
                      borderStyle: "solid",
                      opacity: isVerified && !!pendingSpecialtyRequest ? 0.6 : 1,
                    }}
                  >
                    <option value="">{dp.professionPlaceholder}</option>
                    {/* Preserve a legacy value not in the code taxonomy, so opening
                        the form never silently changes/clears an existing doctor's specialty. */}
                    {profession && !SPECIALTY_CODES.includes(profession) && (
                      <option value={profession}>{getSpecialtyLabel(profession, language)}</option>
                    )}
                    {getSpecialtyOptions(language).map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  {(missingFields.has("profession") || !profession.trim()) && (
                    <p className="mt-1 text-sm" style={{ color: "#DC2626" }}>Este campo es obligatorio.</p>
                  )}
                  {isVerified && !pendingSpecialtyRequest &&
                    profession.trim() &&
                    profession.trim() !== (initialFormRef.current?.profession || "") && (
                      <div
                        className="mt-2 rounded-lg px-3 py-3 text-sm"
                        style={{ backgroundColor: "#EFF6FF", border: "1px solid #BFDBFE", color: "#1E40AF" }}
                      >
                        <p className="mb-2 font-medium">
                          Cambiar tu especialidad requiere adjuntar un documento (PDF) que acredite la nueva
                          especialidad. Un administrador debe aprobarlo.
                        </p>
                        <label
                          className="inline-flex items-center gap-2 cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
                          style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                          </svg>
                          {specialtyDocFile ? "Cambiar documento" : "Subir documento (PDF)"}
                          <input
                            type="file"
                            accept="application/pdf"
                            onChange={(e) => setSpecialtyDocFile(e.target.files?.[0] || null)}
                            className="hidden"
                          />
                        </label>
                        {specialtyDocFile && (
                          <p className="mt-2 text-xs flex items-center gap-1 font-medium" style={{ color: "#166534" }}>
                            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            {specialtyDocFile.name}
                          </p>
                        )}
                        {missingFields.has("specialtyDoc") && !specialtyDocFile && (
                          <p className="mt-1 text-xs" style={{ color: "#DC2626" }}>Este documento es obligatorio.</p>
                        )}
                      </div>
                    )}
                  {pendingSpecialtyRequest && (
                    <div
                      className="mt-2 rounded-lg px-3 py-2 text-sm flex items-start justify-between gap-3"
                      style={{ backgroundColor: "#FFFBEB", border: "1px solid #FDE68A", color: "#92400E" }}
                    >
                      <span>
                        Cambio a <strong>{getSpecialtyLabel(pendingSpecialtyRequest.requestedProfession, language)}</strong> pendiente de aprobación por un administrador.
                      </span>
                      <button
                        type="button"
                        onClick={cancelSpecialtyRequest}
                        className="font-semibold underline whitespace-nowrap"
                        style={{ color: "#92400E" }}
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                  <SubSpecialtyManager language={language} />
                  <PersonalDataChangeManager language={language} me={me} />
                </div>
                <div>
                  <label className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>
                    Teléfono (opcional)
                  </label>
                  <p className="text-xs mt-1 mb-2" style={{ color: "#555" }}>
                    Se muestra a los pacientes al ver los detalles de una cita contigo.
                  </p>
                  <Input
                    type="tel"
                    placeholder="+593999123456"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold" style={{ color: !biography.trim() ? "#B91C1C" : "#1C1C1E" }}>
                    Biografía <span style={{ color: "#B91C1C" }}>*</span>
                  </label>
                  <textarea
                    className="mt-2 w-full rounded-lg px-4 py-3"
                    rows={4}
                    value={biography}
                    onChange={(e) => setBiography(e.target.value)}
                    placeholder="Describe tu experiencia profesional"
                    style={{
                      color: "#1C1C1E",
                      borderColor: (missingFields.has("biography") || !biography.trim()) ? "#DC2626" : "#CCCCCC",
                      borderWidth: "1px",
                      borderStyle: "solid",
                    }}
                  />
                  {(missingFields.has("biography") || !biography.trim()) && (
                    <p className="mt-1 text-sm" style={{ color: "#DC2626" }}>Este campo es obligatorio.</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 pt-4">
                {/* The old free-text "Sub-especialidades" editor (field `specialties`)
                    was replaced by the SubSpecialtyManager above, which requires a
                    document + admin approval per sub-specialty. */}
                <div className="min-w-0 w-full">
                  <h3 className="text-sm font-semibold mb-3" style={{ color: languages.length === 0 ? "#B91C1C" : "#1C1C1E" }}>
                    Idiomas <span style={{ color: "#B91C1C" }}>*</span>
                  </h3>
                  {languages.length === 0 ? (
                    <div className="rounded-xl border-2 px-4 py-4 text-center text-sm mb-3" style={{ borderColor: "#DC2626", color: "#B91C1C", backgroundColor: "#FEF2F2" }}>
                      Ninguno Agregado
                    </div>
                  ) : (
                    <div className="space-y-2 mb-3">
                      {languages.map((item, index) => (
                        <div
                          key={item + index}
                          className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0"
                          style={{ borderColor: "#E5E7EB" }}
                        >
                          <div className="font-semibold truncate flex-1" style={{ color: "#1C1C1E" }}>{item}</div>
                          <div className="flex gap-1 flex-shrink-0 self-center items-center">
                            <button type="button" onClick={() => { setEditingLanguage(item); setNewLanguageName(item); setShowAddLanguage(true); }} className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#1C1C1E", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }} title="Editar"><Pencil className="w-4 h-4" size={16} /></button>
                            <button type="button" onClick={() => setLanguages((prev) => prev.filter((x) => x !== item))} className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#991b1b", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }} title="Eliminar"><Trash2 className="w-4 h-4" size={16} /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => { setEditingLanguage(null); setNewLanguageName(""); setShowAddLanguage(true); }}
                    className="w-full rounded-xl px-4 py-3 font-semibold shadow-sm transition-shadow hover:shadow-md text-sm"
                    style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                  >
                    + Agregar idioma
                  </button>
                </div>
              </div>
              <div className="flex justify-center pt-6">
                <button
                  type="submit"
                  disabled={saving || loading || submittingSpecialtyChange}
                  className="w-full rounded-lg px-4 py-2 text-sm font-medium shadow-sm"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  {submittingSpecialtyChange
                    ? "Enviando solicitud..."
                    : saving
                    ? "Guardando..."
                    : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add insurance modal */}
      {showAddInsurance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={() => { setShowAddInsurance(false); setEditingInsurance(null); }}>
          <div
            className="w-full max-w-md rounded-lg bg-white px-8 py-12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>{editingInsurance ? "Editar aseguradora" : "Agregar aseguradora"}</h3>
              <button
                type="button"
                onClick={() => { setShowAddInsurance(false); setEditingInsurance(null); }}
                className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Nombre <span style={{ color: "#FF0000" }}>*</span></label>
                <input
                  type="text"
                  value={newInsuranceName}
                  onChange={(e) => setNewInsuranceName(e.target.value)}
                  placeholder="Ej: Plan A"
                  className="w-full rounded-lg px-4 py-3"
                  style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Teléfono (opcional)</label>
                <input
                  type="tel"
                  value={newInsurancePhone}
                  onChange={(e) => setNewInsurancePhone(e.target.value)}
                  placeholder="+1 234 567 8900"
                  className="w-full rounded-lg px-4 py-3"
                  style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Email (opcional)</label>
                <input
                  type="email"
                  value={newInsuranceEmail}
                  onChange={(e) => setNewInsuranceEmail(e.target.value)}
                  placeholder="contacto@aseguradora.com"
                  className="w-full rounded-lg px-4 py-3"
                  style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                />
              </div>
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const name = newInsuranceName.trim();
                    if (!name) {
                      showToast("El nombre es requerido", "error");
                      return;
                    }
                    if (newInsuranceEmail.trim() && !isValidEmail(newInsuranceEmail)) {
                      showToast(EMAIL_INVALID_MESSAGE, "error");
                      return;
                    }
                    const newItem = { name, ...(newInsurancePhone.trim() && { phone: newInsurancePhone.trim() }), ...(newInsuranceEmail.trim() && { email: newInsuranceEmail.trim() }) };
                    if (editingInsurance) {
                      if (editingInsurance.name !== name && acceptedInsurances.some((x) => x && x.name === name)) {
                        showToast("Ya existe una aseguradora con ese nombre", "error");
                        return;
                      }
                      setAcceptedInsurances((prev) => prev.map((x) => x === editingInsurance ? newItem : x));
                      setEditingInsurance(null);
                    } else {
                      if (acceptedInsurances.some((x) => x && x.name === name)) {
                        showToast("Ya existe una aseguradora con ese nombre", "error");
                        return;
                      }
                      setAcceptedInsurances((prev) => [...prev, newItem]);
                    }
                    setNewInsuranceName("");
                    setNewInsurancePhone("");
                    setNewInsuranceEmail("");
                    setShowAddInsurance(false);
                  }}
                  className="w-full rounded-lg px-4 py-2 text-sm font-medium shadow-sm"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit appointment type modal */}
      {showAddAppointmentType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8"
          onClick={() => {
            setShowAddAppointmentType(false);
            setEditingAppointmentType(null);
            setTypeName("");
            setTypeDuration("");
            setTypeColor("#3B82F6");
            setTypeFee("");
            setTypeAllowsInPerson(true);
            setTypeAllowsVideoCall(false);
            setTypesError("");
          }}
        >
          <div
            className="w-full max-w-md rounded-lg bg-white px-8 py-12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                {editingAppointmentType ? "Editar tipo de cita" : "Agregar tipo de cita"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddAppointmentType(false);
                  setEditingAppointmentType(null);
                  setTypeName("");
                  setTypeDuration("");
                  setTypeColor("#3B82F6");
                  setTypeFee("");
                  setTypeAllowsInPerson(true);
                  setTypeAllowsVideoCall(false);
                  setTypesError("");
                }}
                className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {typesError && (
              <div className="mb-5 rounded-lg bg-red-50 px-4 py-3 text-sm" style={{ color: "#FF0000" }}>
                {typesError}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveAppointmentType(e);
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>
                  Nombre del tipo de cita <span style={{ color: "#FF0000" }}>*</span>
                </label>
                <input
                  type="text"
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                  placeholder="Ej: Consulta inicial"
                  className="w-full rounded-lg px-4 py-3"
                  style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>
                    Duración (min) <span style={{ color: "#FF0000" }}>*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={typeDuration}
                    onChange={(e) => setTypeDuration(e.target.value)}
                    placeholder="30"
                    className="w-full rounded-lg px-4 py-3"
                    style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>
                    Costo (opcional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={typeFee}
                    onChange={(e) => setTypeFee(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg px-4 py-3"
                    style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                  />
                </div>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={typeColor || "#3B82F6"}
                    onChange={(e) => setTypeColor(e.target.value)}
                    className="h-10 w-14 rounded-lg cursor-pointer"
                  />
                  <span className="text-sm" style={{ color: "#555" }}>{typeColor || "#3B82F6"}</span>
                </div>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>
                  Modalidad <span style={{ color: "#FF0000" }}>*</span>
                </label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setTypeAllowsInPerson((v) => !v)}
                    className="flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-all"
                    style={{
                      backgroundColor: typeAllowsInPerson ? "#70C1E3" : "rgba(112, 193, 227, 0.1)",
                      color: typeAllowsInPerson ? "#1C1C1E" : "#555",
                      border: typeAllowsInPerson ? "2px solid #70C1E3" : "2px solid transparent",
                    }}
                  >
                    {typeAllowsInPerson ? "✓ " : ""}Consultorio
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypeAllowsVideoCall((v) => !v)}
                    disabled={!me?.videoCallsEnabled && !typeAllowsVideoCall}
                    title={
                      !me?.videoCallsEnabled && !typeAllowsVideoCall
                        ? "Las video llamadas no están habilitadas para tu cuenta. Contacta al administrador."
                        : undefined
                    }
                    className="flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50"
                    style={{
                      backgroundColor: typeAllowsVideoCall ? "#70C1E3" : "rgba(112, 193, 227, 0.1)",
                      color: typeAllowsVideoCall ? "#1C1C1E" : "#555",
                      border: typeAllowsVideoCall ? "2px solid #70C1E3" : "2px solid transparent",
                    }}
                  >
                    {typeAllowsVideoCall ? "✓ " : ""}Video llamada
                  </button>
                </div>
                {!me?.videoCallsEnabled && !typeAllowsVideoCall && (
                  <p className="mt-2 text-xs" style={{ color: "#555" }}>
                    Las video llamadas no están habilitadas para tu cuenta. Contacta al administrador para habilitar esta función.
                  </p>
                )}
                {typeAllowsVideoCall && typeAllowsInPerson && (
                  <p className="mt-2 text-xs" style={{ color: "#555" }}>
                    El paciente elegirá consultorio o video llamada al reservar. Si elige video llamada, se creará automáticamente una sala — podrán unirse desde 5 minutos antes de la hora agendada.
                  </p>
                )}
                {typeAllowsVideoCall && !typeAllowsInPerson && (
                  <p className="mt-2 text-xs" style={{ color: "#555" }}>
                    Este tipo solo estará disponible por video llamada. Se creará automáticamente una sala para cada cita — podrán unirse desde 5 minutos antes de la hora agendada.
                  </p>
                )}
                {!typeAllowsInPerson && !typeAllowsVideoCall && (
                  <p className="mt-2 text-xs" style={{ color: "#FF0000" }}>
                    Selecciona al menos una modalidad.
                  </p>
                )}
              </div>
              <div className="flex justify-center pt-4">
                <button
                  type="submit"
                  disabled={typesLoading}
                  className="w-full rounded-lg px-4 py-2 text-sm font-medium shadow-sm"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  {typesLoading ? "Guardando…" : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add sub-especialidad modal (inside edit profile flow) */}
      {/* Add idioma modal (inside edit profile flow) */}
      {showAddLanguage && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={() => { setShowAddLanguage(false); setNewLanguageName(""); setEditingLanguage(null); }}>
          <div
            className="w-full max-w-md rounded-lg bg-white px-8 py-12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>{editingLanguage ? "Editar idioma" : "Agregar idioma"}</h3>
              <button
                type="button"
                onClick={() => { setShowAddLanguage(false); setNewLanguageName(""); setEditingLanguage(null); }}
                className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Nombre <span style={{ color: "#FF0000" }}>*</span></label>
                <input
                  type="text"
                  value={newLanguageName}
                  onChange={(e) => setNewLanguageName(e.target.value)}
                  placeholder="Ej: Español"
                  className="w-full rounded-lg px-4 py-3"
                  style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                />
              </div>
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const name = newLanguageName.trim();
                    if (!name) { showToast("El nombre es requerido", "error"); return; }
                    if (editingLanguage) {
                      if (editingLanguage !== name && languages.includes(name)) { showToast("Ya existe ese idioma", "error"); return; }
                      setLanguages((prev) => prev.map((l) => l === editingLanguage ? name : l));
                      setEditingLanguage(null);
                    } else {
                      if (languages.includes(name)) { showToast("Ya existe ese idioma", "error"); return; }
                      setLanguages((prev) => [...prev, name]);
                    }
                    setNewLanguageName("");
                    setShowAddLanguage(false);
                  }}
                  className="w-full rounded-lg px-4 py-2 text-sm font-medium shadow-sm"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add clinic modal */}
      {showCreateClinic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8 overflow-y-auto" onClick={() => setShowCreateClinic(false)}>
          <div
            className="w-full max-w-lg my-8 rounded-lg bg-white px-8 py-12 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>Crear Nueva Clínica</h3>
              <button
                type="button"
                onClick={() => setShowCreateClinic(false)}
                className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Nombre de la clínica <span style={{ color: "#FF0000" }}>*</span></label>
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="Nombre de la clínica"
                  className="w-full rounded-lg px-4 py-3"
                  style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Email (opcional)</label>
                  <input type="email" value={clinicEmail} onChange={(e) => setClinicEmail(e.target.value)} placeholder="clinic@example.com" className="w-full rounded-lg px-4 py-3" style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Teléfono (opcional)</label>
                  <input type="tel" value={clinicPhone} onChange={(e) => setClinicPhone(e.target.value)} placeholder="+1234567890" className="w-full rounded-lg px-4 py-3" style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }} />
                </div>
              </div>
              {(clinicEmail || clinicPassword) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Contraseña (opcional)</label>
                    <input type="password" value={clinicPassword} onChange={(e) => setClinicPassword(e.target.value)} placeholder="Solo si quieres que la clínica pueda iniciar sesión" className="w-full rounded-lg px-4 py-3" style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Confirmar contraseña (opcional)</label>
                    <input type="password" value={clinicPasswordConfirm} onChange={(e) => setClinicPasswordConfirm(e.target.value)} placeholder="Confirmar contraseña" className="w-full rounded-lg px-4 py-3" style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }} />
                  </div>
                </div>
              )}
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>{dp.timezone ?? "Zona horaria"} *</label>
                <select value={clinicTimezone} onChange={(e) => setClinicTimezone(e.target.value)} className="w-full rounded-lg px-4 py-3 bg-white" style={{ color: clinicTimezone ? "#1C1C1E" : "#9CA3AF", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }}>
                  <option value="">{dp.timezoneSelect ?? "Selecciona una zona horaria"}</option>
                  {TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value} style={{ color: "#1C1C1E" }}>{tz.label}</option>
                  ))}
                </select>
                <p className="text-xs mt-1" style={{ color: "#888" }}>{dp.timezoneHelp ?? "Los horarios de atención se interpretan en esta zona. Necesario para clínicas en otros países."}</p>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>{dp.googleMapsLink ?? "Enlace de Google Maps"} (opcional)</label>
                <input type="url" value={clinicGoogleMapsLink} onChange={(e) => setClinicGoogleMapsLink(e.target.value)} placeholder="https://maps.google.com/..." className="w-full rounded-lg px-4 py-3" style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }} />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>{dp.locationReference ?? "Referencia de ubicación"} (opcional)</label>
                <input type="text" value={clinicLocationReference} onChange={(e) => setClinicLocationReference(e.target.value)} placeholder={dp.locationReferencePlaceholder ?? "Ej: Edificio verde, puerta de madera"} className="w-full rounded-lg px-4 py-3" style={{ color: "#1C1C1E", borderColor: "#CCCCCC", borderWidth: "1px", borderStyle: "solid" }} />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>{dp.accessibility ?? "Accesibilidad"} (opcional)</label>
                <div className="flex flex-wrap gap-2 rounded-lg border p-3" style={{ borderColor: "#E5E7EB" }}>
                  {CLINIC_ACCESSIBILITY_OPTIONS.map((key) => {
                    const labelKey = "accessibility" + key.split("_").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
                    const label = dp[labelKey] ?? key;
                    const selected = clinicAccessibility.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setClinicAccessibility((prev) =>
                            prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
                          );
                        }}
                        className="rounded-full px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#70C1E3] focus:ring-offset-1"
                        style={{
                          backgroundColor: selected ? "rgba(112, 193, 227, 0.35)" : "#F3F4F6",
                          color: selected ? "#1C1C1E" : "#6B7280",
                          border: selected ? "1px solid rgba(112, 193, 227, 0.8)" : "1px solid #E5E7EB",
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>{dp.clinicLocationLabel ?? "Ubicación (opcional)"}</label>
                <p className="text-xs mb-2" style={{ color: "#555" }}>
                  {dp.clinicLocationHelp ?? "Si la agregas, tu clínica aparecerá cuando los pacientes filtren la búsqueda por cercanía. Si la dejas vacía, la clínica funciona igual, solo que no saldrá en la búsqueda por distancia. Para capturarla, ubícate físicamente en la clínica y presiona el botón."}
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => requestCurrentLocation(
                      (lat, lng) => { setClinicLatitude(lat); setClinicLongitude(lng); showToast(dp.clinicLocationCaptured ?? "Ubicación capturada", "success"); },
                      (msg) => showToast(msg, "error"),
                    )}
                    className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm hover:opacity-90"
                    style={{ backgroundColor: "rgba(112, 193, 227, 0.25)", color: "#1C1C1E" }}
                  >
                    {dp.clinicLocationUseCurrent ?? "📍 Usar mi ubicación actual"}
                  </button>
                  {clinicLatitude != null && clinicLongitude != null && (
                    <span className="text-xs" style={{ color: "#15803D" }}>
                      ✓ Ubicación capturada ({clinicLatitude.toFixed(4)}, {clinicLongitude.toFixed(4)})
                    </span>
                  )}
                </div>
              </div>
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    if (!clinicName.trim()) {
                      showToast("El nombre de la clínica es requerido", "error");
                      return;
                    }
                    if (clinicPassword && clinicPassword !== clinicPasswordConfirm) {
                      showToast("Las contraseñas no coinciden", "error");
                      return;
                    }
                    if (clinicEmail.trim() && !isValidEmail(clinicEmail)) {
                      showToast(EMAIL_INVALID_MESSAGE, "error");
                      return;
                    }
                    if (!clinicTimezone) {
                      showToast(dp.timezoneRequired ?? "Selecciona la zona horaria de la clínica", "error");
                      return;
                    }
                    setCreatingClinic(true);
                    try {
                      const clinicData = { name: clinicName.trim() };
                      if (clinicEmail.trim()) clinicData.email = clinicEmail.trim();
                      if (clinicPassword.trim()) {
                        clinicData.password = clinicPassword.trim();
                        clinicData.passwordConfirm = clinicPasswordConfirm.trim();
                      }
                      if (clinicPhone.trim()) clinicData.phone = clinicPhone.trim();
                      if (clinicGoogleMapsLink.trim()) clinicData.googleMapsLink = clinicGoogleMapsLink.trim();
                      if (clinicLocationReference.trim()) clinicData.locationReference = clinicLocationReference.trim();
                      clinicData.timezone = clinicTimezone;
                      if (clinicAccessibility.length > 0) clinicData.accessibility = clinicAccessibility;
                      if (clinicLatitude != null && clinicLongitude != null) {
                        clinicData.latitude = clinicLatitude;
                        clinicData.longitude = clinicLongitude;
                      }
                      await dispatch(linkClinic(clinicData)).unwrap();
                      api.clearCache?.("/doctors/me/clinics");
                      await dispatch(fetchClinics());
                      setClinicName("");
                      setClinicEmail("");
                      setClinicPassword("");
                      setClinicPasswordConfirm("");
                      setClinicPhone("");
                      setClinicGoogleMapsLink("");
                      setClinicLocationReference("");
                      setClinicTimezone("");
                      setClinicAccessibility([]);
                      setClinicLatitude(null);
                      setClinicLongitude(null);
                      setShowCreateClinic(false);
                    } catch (err) {
                      const msg = typeof err === "string" ? err : getUserFacingErrorMessage(err, "Error al crear la clínica.");
                      showToast(msg, "error");
                    } finally {
                      setCreatingClinic(false);
                    }
                  }}
                  disabled={creatingClinic}
                  className="w-full rounded-lg px-4 py-2 text-sm font-medium shadow-sm"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  {creatingClinic ? "Guardando…" : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-4 sm:space-y-6 w-full">
        {/* 1. Clínicas / Consultorios (working hours live inside each clinic) */}
        <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col">
          <h2 className="mb-4 text-base sm:text-lg font-semibold" style={{ color: "#1C1C1E" }}>
            Clínicas / Consultorios
          </h2>
          <p className="mb-4 text-sm" style={{ color: "#555" }}>
            Gestiona las clínicas donde trabajas y los horarios de cada una. Las citas pueden filtrarse por clínica en el calendario.
          </p>

          {clinicsLoading ? (
            <CardLoading label="Cargando clínicas..." />
          ) : clinics.length === 0 ? (
            <div className="rounded-xl border px-4 py-6 text-center text-sm mb-4" style={{ borderColor: "#E5E7EB", color: "#555" }}>
              No tienes clínicas vinculadas. Crea o vincula una clínica para poder agregar horarios de trabajo.
            </div>
          ) : (
            <div className="space-y-6">
              {clinics.map((clinic) => {
                const clinicSchedules = schedulesByClinic[clinic._id] || [];
                const weekdayNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
                return (
                  <div
                    key={clinic._id}
                    className="rounded-xl border p-4"
                    style={{ borderColor: "#E5E7EB" }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate" style={{ color: "#1C1C1E" }}>{clinic.name || clinic._id}</div>
                        {(clinic.googleMapsLink || clinic.locationReference) && (
                          <div className="text-sm mt-1 truncate" style={{ color: "#555" }}>
                            {clinic.locationReference && <span>{clinic.locationReference}</span>}
                            {clinic.googleMapsLink && (
                              <a href={clinic.googleMapsLink} target="_blank" rel="noopener noreferrer" className="ml-1 text-[#70C1E3] hover:underline">
                                {dp.seeLocation ?? "Ver ubicación"}
                              </a>
                            )}
                          </div>
                        )}
                        {clinic.phone && <div className="text-sm mt-1" style={{ color: "#555" }}>{clinic.phone}</div>}
                      </div>
                      <div className="flex gap-1 flex-shrink-0">
                        <button type="button" onClick={() => setEditingClinic(clinic)} className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#1C1C1E", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }} title={canEditClinic(clinic) ? "Editar clínica" : "Ver detalle"} aria-label={canEditClinic(clinic) ? "Editar" : "Ver detalle"}><Pencil className="w-4 h-4" size={16} /></button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDialog({
                              message: "¿Estás seguro de desvincular esta clínica?",
                              onClose: () => setConfirmDialog(null),
                              onConfirm: async () => {
                                try {
                                  await dispatch(unlinkClinic(clinic._id)).unwrap();
                                  if (editingClinic?._id === clinic._id) setEditingClinic(null);
                                } catch (err) {
                                  showToast("Error al desvincular la clínica: " + (err || "Intente nuevamente"), "error");
                                }
                              },
                            });
                          }}
                          className="rounded-lg p-2 shadow-sm hover:opacity-80"
                          style={{ color: "#991b1b", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }}
                          title="Desvincular"
                          aria-label="Desvincular"
                        >
                          <Trash2 className="w-4 h-4" size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="border-t pt-4" style={{ borderColor: "#E5E7EB" }}>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <button
                          type="button"
                          onClick={() => toggleSchedulesExpanded(clinic._id)}
                          className="flex items-center gap-1.5 rounded-lg py-1 pr-1 -ml-1 text-left hover:bg-gray-50 transition-colors"
                          style={{ color: "#6B7280" }}
                          aria-expanded={!collapsedScheduleClinicIds.has(clinic._id)}
                        >
                          {collapsedScheduleClinicIds.has(clinic._id) ? (
                            <ChevronRight className="w-4 h-4 flex-shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 flex-shrink-0" />
                          )}
                          <span className="text-sm font-medium">Horarios de trabajo</span>
                          {!collapsedScheduleClinicIds.has(clinic._id) && clinicSchedules.length > 0 && (
                            <span className="text-xs" style={{ color: "#9CA3AF" }}>({clinicSchedules.length})</span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleForClinicId(clinic._id);
                            setEditingSchedule(null);
                            setScheduleWeekdays([]);
                            setScheduleStartTime("");
                            setScheduleEndTime("");
                            setScheduleClinicId(clinic._id);
                            setScheduleLocationId("");
                            setShowScheduleForm(true);
                          }}
                          className="rounded-lg px-3 py-1.5 text-sm font-medium"
                          style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                        >
                          + Agregar horario
                        </button>
                      </div>
                      {!collapsedScheduleClinicIds.has(clinic._id) && (
                        <>
                          {schedulesLoading ? (
                            <p className="text-sm py-2" style={{ color: "#555" }}>Cargando horarios...</p>
                          ) : clinicSchedules.length === 0 ? (
                            <p className="text-sm py-2" style={{ color: "#6B7280" }}>Sin horarios. Agrega al menos uno para esta clínica.</p>
                          ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                              {clinicSchedules.map((schedule) => (
                                <div key={schedule._id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2" style={{ borderColor: "#E5E7EB" }}>
                                  <span className="text-sm" style={{ color: "#1C1C1E" }}>
                                    {weekdayNames[schedule.weekday]} – {schedule.startTime} a {schedule.endTime}
                                    {schedule.locationId && ` · ${schedule.locationId}`}
                                  </span>
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingSchedule(schedule);
                                        setScheduleForClinicId(null);
                                        setScheduleStartTime(normalizeTimeToHHmm(schedule.startTime) || schedule.startTime || "");
                                        setScheduleEndTime(normalizeTimeToHHmm(schedule.endTime) || schedule.endTime || "");
                                        setScheduleWeekdays([String(schedule.weekday)]);
                                        setScheduleClinicId(schedule.clinic?._id || schedule.clinic || "");
                                        setScheduleLocationId(schedule.locationId || "");
                                        setShowScheduleForm(true);
                                      }}
                                      className="rounded p-1.5 hover:bg-gray-100"
                                      title="Editar"
                                    >
                                      <Pencil className="w-4 h-4" size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDialog({
                                          message: "¿Eliminar este horario?",
                                          onClose: () => setConfirmDialog(null),
                                          onConfirm: async () => {
                                            try {
                                              const cid = schedule.clinic?._id || schedule.clinic;
                                              if (cid) await api.delete(`/doctors/me/clinics/${cid}/schedules/${schedule._id}`);
                                              else await api.delete(`/schedules/me/${schedule._id}`);
                                              if (editingSchedule?._id === schedule._id) { setEditingSchedule(null); setShowScheduleForm(false); }
                                              api.clearCache?.("/schedules");
                                              api.clearCache?.("/doctors/me/clinics");
                                              await loadSchedules();
                                              showToast("Horario eliminado exitosamente", "success");
                                            } catch (err) {
                                              showToast("Error al eliminar el horario: " + (err?.response?.data?.message || "Intente nuevamente"), "error");
                                            }
                                          },
                                        });
                                      }}
                                      className="rounded p-1.5 hover:bg-red-50"
                                      title="Eliminar"
                                    >
                                      <Trash2 className="w-4 h-4" size={14} style={{ color: "#991b1b" }} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 w-full">
            <button type="button" onClick={() => setShowCreateClinic(true)} className="w-full rounded-xl px-4 py-3 font-semibold shadow-sm transition-shadow hover:shadow-md" style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}>
              + {dp.createNewClinic}
            </button>
          </div>
        </section>

        {/* 2. Secretarias */}
        <section id="secretaries" ref={secretariesSectionRef} className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden">
          <h2 className="mb-4 text-base sm:text-lg font-semibold" style={{ color: "#1C1C1E" }}>{dp.secretaries}</h2>
          <p className="mb-4 text-sm" style={{ color: "#555" }}>
            {dp.secretariesDescription}
          </p>

          {/* Pending secretary link requests (secretary requested to link → doctor accept/reject) */}
          {secretaryLinkRequestsLoading ? (
            <div className="mb-4 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "#E5E7EB", color: "#555" }}>{dp.loadingPendingRequests}</div>
          ) : secretaryLinkRequests.length > 0 ? (
            <div className="mb-4">
              <h3 className="text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>{dp.pendingSecretaryRequests}</h3>
              <p className="text-xs mb-2" style={{ color: "#555" }}>{dp.pendingSecretaryRequestsDescription}</p>
              <div className="space-y-2 max-h-48 overflow-y-auto overflow-x-hidden" style={{ scrollbarGutter: "stable" }}>
                {secretaryLinkRequests.map((req) => {
                  const sec = req.secretary && typeof req.secretary === "object" ? req.secretary : null;
                  const name = sec?.fullName || sec?.name || sec?.email || sec?._id || "";
                  const email = sec?.email || "";
                  const requestId = req._id;
                  const acting = secretaryLinkActionId === requestId;
                  return (
                    <div key={requestId} className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0" style={{ borderColor: "#E5E7EB" }}>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate" style={{ color: "#1C1C1E" }}>{name}</div>
                        {email && <div className="text-sm mt-1 truncate" style={{ color: "#555" }}>{email}</div>}
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          type="button"
                          disabled={acting}
                          onClick={async () => {
                            setSecretaryLinkActionId(requestId);
                            try {
                              await api.post(`/doctors/me/secretary-link-requests/${requestId}/accept`);
                              showToast(dp.requestAccepted || "Solicitud aceptada.", "success");
                              dispatch(fetchSecretaries());
                              fetchSecretaryLinkRequests();
                            } catch (err) {
                              showToast(getUserFacingErrorMessage(err, dp.errorAcceptingRequest || "No se pudo aceptar la solicitud."), "error");
                            } finally {
                              setSecretaryLinkActionId(null);
                            }
                          }}
                          className="rounded-lg px-3 py-2 text-sm font-medium flex items-center gap-1 disabled:opacity-60"
                          style={{ backgroundColor: "rgba(34, 197, 94, 0.15)", color: "#15803d" }}
                        >
                          {acting ? (dp.acceptingRequest || "Aceptando...") : (dp.acceptRequest || "Aceptar")}
                        </button>
                        <button
                          type="button"
                          disabled={acting}
                          onClick={async () => {
                            setSecretaryLinkActionId(requestId);
                            try {
                              await api.post(`/doctors/me/secretary-link-requests/${requestId}/reject`);
                              showToast(dp.requestRejected || "Solicitud rechazada.", "success");
                              fetchSecretaryLinkRequests();
                            } catch (err) {
                              showToast(getUserFacingErrorMessage(err, dp.errorRejectingRequest || "No se pudo rechazar la solicitud."), "error");
                            } finally {
                              setSecretaryLinkActionId(null);
                            }
                          }}
                          className="rounded-lg px-3 py-2 text-sm font-medium flex items-center gap-1 disabled:opacity-60"
                          style={{ backgroundColor: "rgba(239, 68, 68, 0.15)", color: "#b91c1c" }}
                        >
                          {acting ? (dp.rejectingRequest || "Rechazando...") : (dp.rejectRequest || "Rechazar")}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {secretariesLoading ? (
            <CardLoading label={dp.loadingSecretaries} />
          ) : secretaries.length === 0 ? (
            <div className="rounded-xl border px-4 py-6 text-center text-sm" style={{ borderColor: "#E5E7EB", color: "#555" }}>{dp.noSecretariesLinked}</div>
          ) : (
            <div className="space-y-3 mb-4 max-h-60 overflow-y-auto overflow-x-hidden min-h-0" style={{ scrollbarGutter: "stable" }}>
              {secretaries.map((secretary) => (
                <div key={secretary._id} className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0" style={{ borderColor: "#E5E7EB" }}>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate" style={{ color: "#1C1C1E" }}>{secretary.fullName || secretary.email || secretary._id}</div>
                    {secretary.email && <div className="text-sm mt-1 truncate" style={{ color: "#555" }}>{secretary.email}</div>}
                    {secretary.phone && <div className="text-sm mt-1" style={{ color: "#555" }}>{secretary.phone}</div>}
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button type="button" className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#1C1C1E", backgroundColor: "rgba(255,255,255,0.9)", border: "1px solid #E5E7EB" }} title="Editar"><Pencil className="w-4 h-4" size={16} /></button>
                    <button type="button" onClick={() => setConfirmDialog({ message: dp.unlinkSecretaryConfirm, onClose: () => setConfirmDialog(null), onConfirm: async () => { try { await dispatch(unlinkSecretary(secretary._id)).unwrap(); } catch (err) { showToast(dp.errorUnlinking + " " + (err || dp.tryAgain), "error"); } } })} className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#991b1b", backgroundColor: "rgba(255,255,255,0.9)", border: "1px solid #E5E7EB" }} title={dp.link}><Trash2 className="w-4 h-4" size={16} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4">
            <label className="mb-2 block text-sm font-semibold" style={{ color: "#1C1C1E" }}>{dp.linkSecretaryByEmail}</label>
            <div className="flex gap-2">
              <input type="email" placeholder={dp.secretaryEmailPlaceholder} value={secretaryEmail} onChange={(e) => setSecretaryEmail(e.target.value)} className="flex-1 rounded-xl px-4 py-3" style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }} onKeyPress={async (e) => { if (e.key === "Enter") { e.preventDefault(); if (!secretaryEmail.trim()) { showToast(dp.enterEmail, "error"); return; } if (!isValidEmail(secretaryEmail)) { showToast(EMAIL_INVALID_MESSAGE, "error"); return; } setLinkingSecretary(true); try { await dispatch(linkSecretary(secretaryEmail.trim())).unwrap(); setSecretaryEmail(""); showToast(dp.secretaryLinkedSuccess, "success"); } catch (err) { showToast(dp.errorLinking + " " + (err || dp.checkEmail), "error"); } finally { setLinkingSecretary(false); } } }} />
              <button type="button" onClick={async () => { if (!secretaryEmail.trim()) { showToast(dp.enterEmail, "error"); return; } if (!isValidEmail(secretaryEmail)) { showToast(EMAIL_INVALID_MESSAGE, "error"); return; } setLinkingSecretary(true); try { await dispatch(linkSecretary(secretaryEmail.trim())).unwrap(); setSecretaryEmail(""); showToast(dp.secretaryLinkedSuccess, "success"); } catch (err) { showToast(dp.errorLinking + " " + (err || dp.checkEmail), "error"); } finally { setLinkingSecretary(false); } }} disabled={linkingSecretary} className="rounded-xl px-4 py-3 font-semibold disabled:opacity-60" style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}>{linkingSecretary ? dp.linking : dp.link}</button>
            </div>
          </div>
        </section>

        {/* 3. Tipos de cita */}
        <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold" style={{ color: appointmentTypes.length === 0 ? "#B91C1C" : "#1C1C1E" }}>
                  {dp.appointmentTypes} {appointmentTypes.length === 0 && <span style={{ color: "#B91C1C" }}>*</span>}
                </h2>
                <p className="mt-1 text-sm" style={{ color: "#555" }}>
                  {dp.appointmentTypesDescription}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleCreateDefaults}
                disabled={typesLoading}
              >
                {dp.createDefaultTypes}
              </Button>
            </div>

            {typesError && (
              <div className="mb-4 rounded-xl bg-red-50 px-4 py-2 text-sm" style={{ color: "#FF0000" }}>
                {typesError}
              </div>
            )}

            {typesLoading && appointmentTypes.length === 0 ? (
              <CardLoading label={dp.loadingAppointmentTypes} />
            ) : appointmentTypes.length === 0 && !typesLoading ? (
              <div className="rounded-xl border px-4 py-6 text-center text-sm mb-4" style={{ borderColor: "#B91C1C", color: "#B91C1C", backgroundColor: "rgba(254, 226, 226, 0.5)" }}>
                {dp.noAppointmentTypesYet}
              </div>
            ) : (
              <div className="space-y-3 mb-4 max-h-60 overflow-y-auto overflow-x-hidden min-h-0" style={{ scrollbarGutter: "stable" }}>
                {appointmentTypes.map((aptType) => (
                  <div
                    key={aptType._id || aptType.name}
                    className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0"
                    style={{ borderColor: "#E5E7EB" }}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="rounded-full w-3 h-3 flex-shrink-0"
                          style={{ backgroundColor: aptType.color || "rgba(112, 193, 227, 0.8)" }}
                        />
                        <span className="font-semibold truncate" style={{ color: "#1C1C1E" }}>{aptType.name}</span>
                        {aptType.allowsVideoCall && aptType.allowsInPerson !== false && (
                          <span
                            className="rounded-full px-2 py-0.5 text-xs font-medium"
                            style={{ backgroundColor: "rgba(112, 193, 227, 0.2)", color: "#1C1C1E" }}
                          >
                            Consultorio + Video
                          </span>
                        )}
                        {aptType.allowsVideoCall && aptType.allowsInPerson === false && (
                          <span
                            className="rounded-full px-2 py-0.5 text-xs font-medium"
                            style={{ backgroundColor: "rgba(112, 193, 227, 0.2)", color: "#1C1C1E" }}
                          >
                            Solo video llamada
                          </span>
                        )}
                      </div>
                      <div className="text-sm mt-1 flex flex-wrap gap-x-3 gap-y-0" style={{ color: "#555" }}>
                        <span>{aptType.defaultDurationMinutes ?? aptType.duration ?? "—"} {dp.min}</span>
                        {(aptType.fee != null && aptType.fee !== "" && !Number.isNaN(Number(aptType.fee))) && (
                          <span>{dp.cost} ${Number(aptType.fee)}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0 self-center items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAppointmentType(aptType);
                          setTypeName(aptType.name || "");
                          setTypeDuration(String(aptType.defaultDurationMinutes ?? aptType.duration ?? ""));
                          setTypeColor(aptType.color || "#3B82F6");
                          setTypeFee(aptType.fee != null && aptType.fee !== "" ? String(aptType.fee) : "");
                          setTypeAllowsInPerson(aptType.allowsInPerson !== false);
                          setTypeAllowsVideoCall(!!aptType.allowsVideoCall);
                          setShowAddAppointmentType(true);
                        }}
                        className="rounded-lg p-2 shadow-sm hover:opacity-80"
                        style={{ color: "#1C1C1E", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }}
                        title={dp.edit}
                        aria-label={dp.edit}
                      >
                        <Pencil className="w-4 h-4" size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDialog({
                            message: dp.deleteTypeConfirm,
                            onClose: () => setConfirmDialog(null),
                            onConfirm: async () => {
                              try {
                                await deleteAppointmentType(aptType._id);
                                setConfirmDialog(null);
                              } catch {
                                setConfirmDialog(null);
                              }
                            },
                          });
                        }}
                        className="rounded-lg p-2 shadow-sm hover:opacity-80"
                        style={{ color: "#991b1b", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }}
                        title={c.delete}
                        aria-label={c.delete}
                      >
                        <Trash2 className="w-4 h-4" size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 w-full">
              <button
                type="button"
                onClick={() => {
                  setEditingAppointmentType(null);
                  setTypeName("");
                  setTypeDuration("");
                  setTypeColor("#3B82F6");
                  setTypeFee("");
                  setTypeAllowsInPerson(true);
                  setTypeAllowsVideoCall(false);
                  setShowAddAppointmentType(true);
                }}
                className="w-full rounded-xl px-4 py-3 font-semibold shadow-sm transition-shadow hover:shadow-md"
                style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
              >
                + {dp.addAppointmentType}
              </button>
            </div>
          </section>

        {/* 4. Aseguradoras aceptadas (opcional) */}
        <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col">
          <h2 className="mb-4 text-base sm:text-lg font-semibold" style={{ color: "#1C1C1E" }}>
            Aseguradoras aceptadas
          </h2>
          <p className="mb-4 text-sm" style={{ color: "#555" }}>Gestiona las aseguradoras o planes que aceptas. Opcional.</p>
          {acceptedInsurances.length === 0 ? (
            <div className="rounded-xl border px-4 py-6 text-center text-sm mb-4" style={{ borderColor: "#E5E7EB", color: "#6B7280" }}>No tienes aseguradoras agregadas. Puedes agregar las que aceptes.</div>
          ) : (
            <div className="space-y-3 mb-4 max-h-60 overflow-y-auto overflow-x-hidden min-h-0" style={{ scrollbarGutter: "stable" }}>
              {acceptedInsurances.map((ins, index) => (
                <div key={ins.name + index} className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0" style={{ borderColor: "#E5E7EB" }}>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate" style={{ color: "#1C1C1E" }}>{ins.name || "Sin nombre"}</div>
                    {(ins.phone || ins.email) && <div className="text-sm mt-1 truncate" style={{ color: "#555" }}>{[ins.phone, ins.email].filter(Boolean).join(" · ")}</div>}
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button type="button" onClick={() => { setEditingInsurance(ins); setNewInsuranceName(ins.name || ""); setNewInsurancePhone(ins.phone || ""); setNewInsuranceEmail(ins.email || ""); setShowAddInsurance(true); }} className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#1C1C1E", backgroundColor: "rgba(255,255,255,0.9)", border: "1px solid #E5E7EB" }} title="Editar"><Pencil className="w-4 h-4" size={16} /></button>
                    <button type="button" onClick={() => setConfirmDialog({ message: "¿Eliminar esta aseguradora?", onClose: () => setConfirmDialog(null), onConfirm: () => { setAcceptedInsurances((prev) => prev.filter((x) => x !== ins)); setConfirmDialog(null); } })} className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#991b1b", backgroundColor: "rgba(255,255,255,0.9)", border: "1px solid #E5E7EB" }} title="Eliminar"><Trash2 className="w-4 h-4" size={16} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={() => { setEditingInsurance(null); setNewInsuranceName(""); setNewInsurancePhone(""); setNewInsuranceEmail(""); setShowAddInsurance(true); }} className="w-full rounded-xl px-4 py-3 font-semibold shadow-sm" style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}>+ Agregar aseguradora</button>
        </section>

        {/* 5. Métodos de pago que acepta */}
        <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden">
          <h2 className="mb-4 text-base sm:text-lg font-semibold" style={{ color: "#1C1C1E" }}>Métodos de pago que acepta</h2>
          <p className="mb-4 text-sm" style={{ color: "#555" }}>Próximamente: podrás indicar los métodos de pago que aceptas en consulta.</p>
          <div className="rounded-xl border px-4 py-6 text-center text-sm" style={{ borderColor: "#E5E7EB", color: "#6B7280" }}>Contenido en desarrollo.</div>
        </section>

        {/* 6. Servicios que ofrece */}
        <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden">
          <h2 className="mb-4 text-base sm:text-lg font-semibold" style={{ color: "#1C1C1E" }}>Subespecialidades</h2>
          <p className="mb-4 text-sm" style={{ color: "#555" }}>Subespecialidades aprobadas que ven tus pacientes.</p>
          {(() => {
            const subs = (me?.profile || me)?.subSpecialties || [];
            return subs.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {subs.map((s, i) => (
                  <span key={i} className="rounded-full px-3 py-1 text-sm" style={{ backgroundColor: "rgba(112, 193, 227, 0.2)", color: "#1C1C1E" }}>{s}</span>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border px-4 py-6 text-center text-sm" style={{ borderColor: "#E5E7EB", color: "#6B7280" }}>Edita tu perfil para agregar subespecialidades.</div>
            );
          })()}
        </section>

          {/* 7. Vacaciones */}
          <section className="rounded-2xl bg-white/90 p-6 shadow-sm w-full min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                  Vacaciones
                </h2>
                <p className="mt-1 text-sm" style={{ color: "#555" }}>
                  Programa tus vacaciones. Durante estos períodos no se podrán crear citas.
                </p>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={loadVacations} disabled={vacationsLoading} title="Actualizar">
                  {vacationsLoading ? "…" : "↻"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowVacationForm(!showVacationForm)}
                >
                  {showVacationForm ? "Cancelar" : "+ Agregar"}
                </Button>
              </div>
            </div>

            {vacationsError && (
              <div className="mb-4 rounded-xl bg-red-50 px-4 py-2 text-sm" style={{ color: "#FF0000" }}>
                {vacationsError}
              </div>
            )}

            {showVacationForm && (
              <div className="mb-6 rounded-xl border p-4" style={{ borderColor: "#E5E7EB" }}>
                <h3 className="mb-4 text-md font-semibold" style={{ color: "#1C1C1E" }}>
                  Nueva Vacación
                </h3>
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>
                        Fecha de inicio <span style={{ color: "#FF0000" }}>*</span>
                      </label>
                      <input
                        type="date"
                        value={vacationStartDate}
                        onChange={(e) => setVacationStartDate(e.target.value)}
                        className="w-full rounded-xl px-4 py-3"
                        style={{
                          color: "#1C1C1E",
                          borderColor: "#CCCCCC",
                          borderWidth: "1px",
                          borderStyle: "solid",
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>
                        Fecha de fin <span style={{ color: "#FF0000" }}>*</span>
                      </label>
                      <input
                        type="date"
                        value={vacationEndDate}
                        onChange={(e) => setVacationEndDate(e.target.value)}
                        className="w-full rounded-xl px-4 py-3"
                        style={{
                          color: "#1C1C1E",
                          borderColor: "#CCCCCC",
                          borderWidth: "1px",
                          borderStyle: "solid",
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>
                      Motivo (opcional)
                    </label>
                    <input
                      type="text"
                      value={vacationReason}
                      onChange={(e) => setVacationReason(e.target.value)}
                      placeholder="Ej: Vacaciones anuales"
                      className="w-full rounded-xl px-4 py-3"
                      style={{
                        color: "#1C1C1E",
                        borderColor: "#CCCCCC",
                        borderWidth: "1px",
                        borderStyle: "solid",
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                    if (!vacationStartDate || !vacationEndDate) {
                      showToast("Por favor ingrese las fechas de inicio y fin", "error");
                      return;
                    }
                    const start = new Date(vacationStartDate);
                    const end = new Date(vacationEndDate);
                    if (end <= start) {
                      showToast("La fecha de fin debe ser posterior a la fecha de inicio", "error");
                      return;
                    }
                      setCreatingVacation(true);
                      setVacationsError("");
                      try {
                        const payload = {
                          startDate: new Date(start.setHours(0, 0, 0, 0)).toISOString(),
                          endDate: new Date(end.setHours(23, 59, 59, 999)).toISOString(),
                        };
                        if (vacationReason.trim()) {
                          payload.reason = vacationReason.trim();
                        }
                        await api.post("/vacations", payload);
                        setVacationStartDate("");
                        setVacationEndDate("");
                        setVacationReason("");
                        setShowVacationForm(false);
                        await loadVacations();
                      } catch (err) {
                        setVacationsError(
                          err?.response?.data?.message || "No se pudo crear la vacación"
                        );
                      } finally {
                        setCreatingVacation(false);
                      }
                    }}
                    disabled={creatingVacation}
                    className="w-full rounded-xl px-4 py-3 font-semibold shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
                    style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                  >
                    {creatingVacation ? "Creando..." : "Crear Vacación"}
                  </button>
                </div>
              </div>
            )}

            {vacationsLoading ? (
              <CardLoading label="Cargando vacaciones..." />
            ) : vacations.length === 0 ? (
              <div className="rounded-xl border px-4 py-6 text-center text-sm" style={{ borderColor: "#E5E7EB", color: "#555" }}>
                No tienes vacaciones programadas.
              </div>
            ) : (
              <div className="space-y-3 max-h-60 overflow-y-auto overflow-x-hidden min-h-0" style={{ scrollbarGutter: "stable" }}>
                {vacations.map((vacation) => (
                  <div
                    key={vacation._id}
                    className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0"
                    style={{ borderColor: "#E5E7EB" }}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate" style={{ color: "#1C1C1E" }}>
                        {format(parseISO(vacation.startDate), "dd/MM/yyyy")} - {format(parseISO(vacation.endDate), "dd/MM/yyyy")}
                      </div>
                      {vacation.reason && (
                        <div className="text-sm mt-1 truncate" style={{ color: "#555" }}>
                          {vacation.reason}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1 flex-shrink-0 self-center items-center">
                      <button type="button" className="rounded-lg p-2 shadow-sm hover:opacity-80" style={{ color: "#1C1C1E", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }} title="Editar" aria-label="Editar"><Pencil className="w-4 h-4" size={16} /></button>
                      <button
                        type="button"
                        onClick={() => {
                        setConfirmDialog({
                          message: "¿Estás seguro de eliminar esta vacación?",
                          onClose: () => setConfirmDialog(null),
                          onConfirm: async () => {
                              try {
                                await api.delete(`/vacations/${vacation._id}`);
                                await loadVacations();
                              } catch (err) {
                                showToast("Error al eliminar la vacación: " + (err?.response?.data?.message || "Intente nuevamente"), "error");
                              }
                            },
                          });
                        }}
                        className="rounded-lg p-2 shadow-sm hover:opacity-80"
                        style={{ color: "#991b1b", backgroundColor: "rgba(255, 255, 255, 0.9)", borderColor: "#E5E7EB", borderWidth: "1px", borderStyle: "solid" }}
                        title="Eliminar"
                        aria-label="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7c. Correo electrónico — cambio verificado (RGPD Art. 16) */}
          <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col">
            <h2 className="text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
              Correo electrónico
            </h2>
            <p className="text-sm mb-4" style={{ color: "#555" }}>
              Correo actual: <strong>{displayEmail || "—"}</strong>. Para cambiarlo, enviaremos
              un código de confirmación a la nueva dirección.
            </p>
            {emailPhase === "form" ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                  <Input
                    type="email"
                    placeholder="Nuevo correo electrónico"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                  <Input
                    type="password"
                    placeholder="Tu contraseña actual"
                    value={emailChangePassword}
                    onChange={(e) => setEmailChangePassword(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleRequestEmailChangeCode}
                  disabled={requestingEmailCode || !newEmail.trim() || !emailChangePassword}
                  variant="secondary"
                  className="mt-4 self-start"
                >
                  {requestingEmailCode ? "Enviando código..." : "Enviar código de confirmación"}
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm mb-3" style={{ color: "#555" }}>
                  Ingresa el código que enviamos a <strong>{newEmail}</strong>.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
                  <Input
                    placeholder="Código de confirmación"
                    value={emailChangeCode}
                    onChange={(e) => setEmailChangeCode(e.target.value)}
                  />
                </div>
                <div className="mt-4 flex gap-3">
                  <Button
                    type="button"
                    onClick={handleConfirmEmailChange}
                    disabled={confirmingEmail || !emailChangeCode.trim()}
                    variant="secondary"
                  >
                    {confirmingEmail ? "Confirmando..." : "Confirmar cambio"}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => { setEmailPhase("form"); setEmailChangeCode(""); }}
                    variant="ghost"
                  >
                    Cancelar
                  </Button>
                </div>
              </>
            )}
          </section>

          {/* 8. Seguridad */}
          <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col">
            <h2 className="text-lg font-semibold mb-4" style={{ color: "#1C1C1E" }}>
              Seguridad
            </h2>
            {passwordChangePhase === "form" ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
                  <Input
                    type="password"
                    placeholder="Contraseña actual"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                  <Input
                    type="password"
                    placeholder="Nueva contraseña"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <Input
                    type="password"
                    placeholder="Confirmar nueva contraseña"
                    value={newPasswordConfirm}
                    onChange={(e) => setNewPasswordConfirm(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleRequestPasswordChangeCode}
                  disabled={
                    requestingPasswordCode ||
                    !currentPassword ||
                    !newPassword ||
                    newPassword !== newPasswordConfirm
                  }
                  variant="secondary"
                  className="mt-4 self-start"
                >
                  {requestingPasswordCode ? "Enviando código..." : "Enviar código de confirmación"}
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm mb-3" style={{ color: "#555" }}>
                  Ingresa el código de confirmación que enviamos a tu correo.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
                  <Input
                    placeholder="Código de confirmación"
                    value={passwordChangeCode}
                    onChange={(e) => setPasswordChangeCode(e.target.value)}
                  />
                </div>
                <div className="mt-4 flex gap-3">
                  <Button
                    type="button"
                    onClick={handleConfirmPasswordChange}
                    disabled={changingPassword || !passwordChangeCode}
                    variant="secondary"
                  >
                    {changingPassword ? "Guardando..." : "Confirmar cambio"}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setPasswordChangePhase("form");
                      setPasswordChangeCode("");
                    }}
                    variant="ghost"
                  >
                    Cancelar
                  </Button>
                </div>
              </>
            )}
          </section>

          {/* 8b. Documentos de verificación — antes era una pestaña propia. */}
          <section className="w-full min-w-0">
            <Documents embedded />
          </section>

          {/* 8c. Privacidad — descargar mis datos (RGPD Art. 15/20) */}
          <section className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col">
            <h2 className="text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
              Mis datos
            </h2>
            <p className="text-sm mb-4" style={{ color: "#555" }}>
              Descarga una copia de todos tus datos (perfil, citas, mensajes,
              documentos y más) en formato JSON legible por máquina.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={handleExportData}
              disabled={exportingData}
              className="self-start"
            >
              {exportingData ? "Preparando..." : "Descargar mis datos"}
            </Button>
          </section>

          {/* 9. Zona de peligro — self-service account deletion */}
          <section
            className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full min-w-0 overflow-hidden flex flex-col"
            style={{ borderColor: "#FECACA", borderWidth: 1, borderStyle: "solid" }}
          >
            <h2 className="text-lg font-semibold mb-1" style={{ color: "#B91C1C" }}>
              Eliminar cuenta
            </h2>
            <p className="text-sm mb-4" style={{ color: "#555" }}>
              La eliminación de tu cuenta es permanente e inmediata. Se borrarán
              todos tus datos, incluidas tus citas agendadas, y no se puede
              deshacer. Los pacientes con citas próximas serán notificados de la
              cancelación.
            </p>
            <button
              type="button"
              disabled={deletionLoading}
              onClick={handleDeleteAccount}
              className="mt-2 self-start rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "#DC2626" }}
            >
              {deletionLoading ? "Eliminando..." : "Eliminar mi cuenta"}
            </button>
          </section>
        </div>

        {/* Clinic detail / edit modal */}
        {editingClinic && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8 overflow-y-auto"
            onClick={() => setEditingClinic(null)}
          >
            <div
              className="w-full max-w-md rounded-lg bg-white px-8 py-8 shadow-2xl my-8"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                  {canEditClinic(editingClinic) ? "Editar clínica" : "Detalle de clínica"}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingClinic(null)}
                  className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                  style={{ color: "#555" }}
                  aria-label="Cerrar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {canEditClinic(editingClinic) ? (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>Nombre <span style={{ color: "#FF0000" }}>*</span></label>
                    <input
                      type="text"
                      value={editClinicName}
                      onChange={(e) => setEditClinicName(e.target.value)}
                      placeholder="Nombre de la clínica"
                      className="w-full rounded-lg px-4 py-3 border"
                      style={{ borderColor: "#CCCCCC", color: "#1C1C1E" }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>Teléfono (opcional)</label>
                    <input
                      type="tel"
                      value={editClinicPhone}
                      onChange={(e) => setEditClinicPhone(e.target.value)}
                      placeholder="+1234567890"
                      className="w-full rounded-lg px-4 py-3 border"
                      style={{ borderColor: "#CCCCCC", color: "#1C1C1E" }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>{dp.timezone ?? "Zona horaria"} *</label>
                    <select value={editClinicTimezone} onChange={(e) => setEditClinicTimezone(e.target.value)} className="w-full rounded-lg px-4 py-3 border bg-white" style={{ borderColor: "#CCCCCC", color: editClinicTimezone ? "#1C1C1E" : "#9CA3AF" }}>
                      <option value="">{dp.timezoneSelect ?? "Selecciona una zona horaria"}</option>
                      {TIMEZONES.map((tz) => (
                        <option key={tz.value} value={tz.value} style={{ color: "#1C1C1E" }}>{tz.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>{dp.googleMapsLink ?? "Enlace de Google Maps"} (opcional)</label>
                    <input type="url" value={editClinicGoogleMapsLink} onChange={(e) => setEditClinicGoogleMapsLink(e.target.value)} placeholder="https://maps.google.com/..." className="w-full rounded-lg px-4 py-3 border" style={{ borderColor: "#CCCCCC", color: "#1C1C1E" }} />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>{dp.locationReference ?? "Referencia de ubicación"} (opcional)</label>
                    <input type="text" value={editClinicLocationReference} onChange={(e) => setEditClinicLocationReference(e.target.value)} placeholder={dp.locationReferencePlaceholder ?? "Ej: Edificio verde, puerta de madera"} className="w-full rounded-lg px-4 py-3 border" style={{ borderColor: "#CCCCCC", color: "#1C1C1E" }} />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>{dp.accessibility ?? "Accesibilidad"} (opcional)</label>
                    <div className="flex flex-wrap gap-2 rounded-lg border p-3" style={{ borderColor: "#E5E7EB" }}>
                      {CLINIC_ACCESSIBILITY_OPTIONS.map((key) => {
                        const labelKey = "accessibility" + key.split("_").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
                        const label = dp[labelKey] ?? key;
                        const selected = editClinicAccessibility.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setEditClinicAccessibility((prev) =>
                                prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
                              );
                            }}
                            className="rounded-full px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#70C1E3] focus:ring-offset-1"
                            style={{
                              backgroundColor: selected ? "rgba(112, 193, 227, 0.35)" : "#F3F4F6",
                              color: selected ? "#1C1C1E" : "#6B7280",
                              border: selected ? "1px solid rgba(112, 193, 227, 0.8)" : "1px solid #E5E7EB",
                            }}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>{dp.clinicLocationLabel ?? "Ubicación (opcional)"}</label>
                    <p className="text-xs mb-2" style={{ color: "#555" }}>
                      {dp.clinicLocationHelp ?? "Si la agregas, tu clínica aparecerá cuando los pacientes filtren la búsqueda por cercanía. Si la dejas vacía, la clínica funciona igual, solo que no saldrá en la búsqueda por distancia. Para capturarla, ubícate físicamente en la clínica y presiona el botón."}
                    </p>
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => requestCurrentLocation(
                          (lat, lng) => { setEditClinicLatitude(lat); setEditClinicLongitude(lng); showToast(dp.clinicLocationCaptured ?? "Ubicación capturada", "success"); },
                          (msg) => showToast(msg, "error"),
                        )}
                        className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm hover:opacity-90"
                        style={{ backgroundColor: "rgba(112, 193, 227, 0.25)", color: "#1C1C1E" }}
                      >
                        {dp.clinicLocationUseCurrent ?? "📍 Usar mi ubicación actual"}
                      </button>
                      {editClinicLatitude != null && editClinicLongitude != null ? (
                        <span className="text-xs" style={{ color: "#15803D" }}>
                          ✓ Ubicación configurada ({editClinicLatitude.toFixed(4)}, {editClinicLongitude.toFixed(4)})
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: "#B45309" }}>
                          Sin ubicación — no aparecerá en búsquedas por distancia
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-6 flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setEditingClinic(null)}
                      className="rounded-lg px-4 py-2 font-medium border"
                      style={{ borderColor: "#E5E7EB", color: "#555" }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={savingClinic || !editClinicName?.trim() || !editClinicTimezone}
                      onClick={async () => {
                        if (!editClinicName?.trim()) {
                          showToast("El nombre es requerido", "error");
                          return;
                        }
                        if (!editClinicTimezone) {
                          showToast(dp.timezoneRequired ?? "Selecciona la zona horaria de la clínica", "error");
                          return;
                        }
                        setSavingClinic(true);
                        try {
                          const body = {
                            name: editClinicName.trim(),
                            timezone: editClinicTimezone,
                            ...(editClinicPhone?.trim() && { phone: editClinicPhone.trim() }),
                          };
                          if (editClinicGoogleMapsLink?.trim()) body.googleMapsLink = editClinicGoogleMapsLink.trim();
                          if (editClinicLocationReference?.trim()) body.locationReference = editClinicLocationReference.trim();
                          body.accessibility = editClinicAccessibility.length > 0 ? editClinicAccessibility : [];
                          if (editClinicLatitude != null && editClinicLongitude != null) {
                            body.latitude = editClinicLatitude;
                            body.longitude = editClinicLongitude;
                          }
                          await dispatch(updateClinic({ clinicId: editingClinic._id, body })).unwrap();
                          api.clearCache?.("/doctors/me/clinics");
                          await dispatch(fetchClinics());
                          setEditingClinic(null);
                          showToast("Clínica actualizada correctamente", "success");
                        } catch (err) {
                          const msg = typeof err === "string" ? err : getUserFacingErrorMessage(err, "No se pudo actualizar la clínica.");
                          showToast(msg, "error");
                        } finally {
                          setSavingClinic(false);
                        }
                      }}
                      className="rounded-lg px-4 py-2 font-medium"
                      style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                    >
                      {savingClinic ? "Guardando..." : "Guardar"}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-3 text-sm">
                    <div>
                      <span className="font-medium" style={{ color: "#6B7280" }}>Nombre</span>
                      <p className="mt-0.5" style={{ color: "#1C1C1E" }}>{editingClinic.name || editingClinic._id || "—"}</p>
                    </div>
                    {(editingClinic.googleMapsLink || editingClinic.locationReference) && (
                      <div className="space-y-1">
                        {editingClinic.googleMapsLink && (
                          <div>
                            <span className="font-medium" style={{ color: "#6B7280" }}>{dp.googleMapsLink ?? "Enlace de Google Maps"}</span>
                            <p className="mt-0.5" style={{ color: "#1C1C1E" }}>
                              <a href={editingClinic.googleMapsLink} target="_blank" rel="noopener noreferrer" className="text-[#70C1E3] hover:underline break-all">{editingClinic.googleMapsLink}</a>
                            </p>
                          </div>
                        )}
                        {editingClinic.locationReference && (
                          <div>
                            <span className="font-medium" style={{ color: "#6B7280" }}>{dp.locationReference ?? "Referencia de ubicación"}</span>
                            <p className="mt-0.5" style={{ color: "#1C1C1E" }}>{editingClinic.locationReference}</p>
                          </div>
                        )}
                      </div>
                    )}
                    {(editingClinic.phone || editingClinic.email) && (
                      <div>
                        <span className="font-medium" style={{ color: "#6B7280" }}>Contacto</span>
                        <p className="mt-0.5" style={{ color: "#1C1C1E" }}>
                          {[editingClinic.phone, editingClinic.email].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </div>
                    )}
                    {Array.isArray(editingClinic.accessibility) && editingClinic.accessibility.length > 0 && (
                      <div>
                        <span className="font-medium" style={{ color: "#6B7280" }}>{dp.accessibility ?? "Accesibilidad"}</span>
                        <p className="mt-0.5 flex flex-wrap gap-1.5" style={{ color: "#1C1C1E" }}>
                          {editingClinic.accessibility.map((key) => {
                            const labelKey = "accessibility" + key.split("_").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
                            return <span key={key} className="rounded bg-gray-100 px-2 py-0.5 text-xs">{dp[labelKey] ?? key}</span>;
                          })}
                        </p>
                      </div>
                    )}
                  </div>
                  <p className="mt-4 text-xs" style={{ color: "#6B7280" }}>Solo el doctor que creó esta clínica puede editar sus datos. Para modificar, contacte al creador o desvincule y vincule otra clínica.</p>
                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setEditingClinic(null)}
                      className="rounded-lg px-4 py-2 font-medium"
                      style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                    >
                      Cerrar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Schedule form modal (add/edit working hours per clinic) */}
        {showScheduleForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 sm:p-6 overflow-y-auto" onClick={() => { setShowScheduleForm(false); setEditingSchedule(null); setScheduleForClinicId(null); }}>
            <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl my-8" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>{editingSchedule ? "Editar horario" : "Nuevo horario"}</h3>
                <button type="button" onClick={() => { setShowScheduleForm(false); setEditingSchedule(null); setScheduleForClinicId(null); }} className="rounded-lg p-2 hover:bg-gray-100" style={{ color: "#555" }} aria-label="Cerrar"><X className="w-5 h-5" /></button>
              </div>
              {schedulesError && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm" style={{ color: "#B91C1C" }}>{schedulesError}</div>}
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium" style={{ color: "#555" }}>Días de la semana <span style={{ color: "#FF0000" }}>*</span></label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[{ value: "0", label: "Dom" }, { value: "1", label: "Lun" }, { value: "2", label: "Mar" }, { value: "3", label: "Mié" }, { value: "4", label: "Jue" }, { value: "5", label: "Vie" }, { value: "6", label: "Sáb" }].map((day) => (
                      <label key={day.value} className="flex items-center gap-2 p-2 rounded-lg border cursor-pointer" style={{ borderColor: scheduleWeekdays.includes(day.value) ? "#70C1E3" : "#E5E7EB", backgroundColor: scheduleWeekdays.includes(day.value) ? "rgba(112, 193, 227, 0.1)" : "transparent" }}>
                        <input type="checkbox" value={day.value} checked={scheduleWeekdays.includes(day.value)} onChange={(e) => e.target.checked ? setScheduleWeekdays([...scheduleWeekdays, day.value]) : setScheduleWeekdays(scheduleWeekdays.filter((d) => d !== day.value))} className="rounded" style={{ accentColor: "#70C1E3" }} />
                        <span className="text-sm" style={{ color: "#1C1C1E" }}>{day.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>Hora inicio <span style={{ color: "#FF0000" }}>*</span></label>
                    <TimeSelect
                      value={scheduleStartTime}
                      onChange={setScheduleStartTime}
                      ariaLabel="Hora de inicio"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium" style={{ color: "#555" }}>Hora fin <span style={{ color: "#FF0000" }}>*</span></label>
                    <TimeSelect
                      value={scheduleEndTime}
                      onChange={setScheduleEndTime}
                      ariaLabel="Hora de fin"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={creatingSchedule}
                  onClick={async () => {
                    const startNorm = normalizeTimeToHHmm(scheduleStartTime);
                    const endNorm = normalizeTimeToHHmm(scheduleEndTime);
                    if (scheduleWeekdays.length === 0) {
                      showToast("Selecciona al menos un día y completa inicio y fin", "error");
                      return;
                    }
                    if (!startNorm || !endNorm) {
                      showToast("Usa formato 24 horas (ej. 08:00 o 19:00). La hora de fin debe ser posterior a la de inicio.", "error");
                      return;
                    }
                    const [s0, s1] = startNorm.split(":").map(Number);
                    const [e0, e1] = endNorm.split(":").map(Number);
                    if (e0 < s0 || (e0 === s0 && e1 <= s1)) {
                      showToast("La hora de fin debe ser posterior a la de inicio", "error");
                      return;
                    }
                    setCreatingSchedule(true);
                    setSchedulesError("");
                    try {
                      if (editingSchedule) {
                        const clinicId = editingSchedule.clinic?._id || editingSchedule.clinic;
                        if (!clinicId) {
                          showToast("Horario sin clínica; no se puede editar.", "error");
                          setCreatingSchedule(false);
                          return;
                        }
                        const payload = { startTime: startNorm, endTime: endNorm, weekday: Number(scheduleWeekdays[0]) };
                        await api.patch(`/doctors/me/clinics/${clinicId}/schedules/${editingSchedule._id}`, payload);
                        setShowScheduleForm(false);
                        setEditingSchedule(null);
                        setScheduleForClinicId(null);
                        setScheduleWeekdays([]);
                        setScheduleStartTime("");
                        setScheduleEndTime("");
                        setScheduleLocationId("");
                        api.clearCache?.("/schedules");
                        api.clearCache?.("/doctors/me/clinics");
                        await loadSchedules();
                        showToast("Horario actualizado correctamente", "success");
                      } else {
                        const clinicId = scheduleForClinicId || scheduleClinicId;
                        if (!clinicId?.trim()) {
                          showToast("Selecciona una clínica para agregar horarios.", "error");
                          setCreatingSchedule(false);
                          return;
                        }
                        const basePayload = { startTime: startNorm, endTime: endNorm };
                        await Promise.all(scheduleWeekdays.map((weekday) => api.post(`/doctors/me/clinics/${clinicId}/schedules`, { ...basePayload, weekday: Number(weekday) })));
                        setScheduleWeekdays([]);
                        setScheduleStartTime("");
                        setScheduleEndTime("");
                        setScheduleLocationId("");
                        setScheduleForClinicId(null);
                        setShowScheduleForm(false);
                        api.clearCache?.("/schedules");
                        api.clearCache?.("/doctors/me/clinics");
                        await loadSchedules();
                        showToast(`Horarios creados (${scheduleWeekdays.length} día(s))`, "success");
                      }
                    } catch (err) {
                      setSchedulesError(err?.response?.data?.message || "No se pudieron guardar los horarios");
                    } finally {
                      setCreatingSchedule(false);
                    }
                  }}
                  className="w-full rounded-xl px-4 py-3 font-semibold"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  {creatingSchedule ? "Guardando..." : editingSchedule ? "Guardar cambios" : `Crear horario${scheduleWeekdays.length !== 1 ? "s" : ""}`}
                </button>
              </div>
            </div>
          </div>
        )}

        {(formError || error) && (
          <div className="rounded-xl bg-red-50 px-4 py-3 text-sm" style={{ color: "#FF0000" }}>
            {formError || error}
          </div>
        )}

        {successMessage && (
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm" style={{ color: "#34B233" }}>
            {successMessage}
          </div>
        )}

      <Toast toast={toast} onClose={hideToast} />
      <ConfirmDialog
        open={!!confirmDialog}
        onClose={confirmDialog?.onClose || (() => setConfirmDialog(null))}
        onConfirm={
          confirmDialog?.requiresPassword
            ? () => deleteAccount(deletePassword)
            : confirmDialog?.onConfirm || (() => {})
        }
        message={confirmDialog?.message || ""}
        confirmText={
          confirmDialog?.requiresPassword
            ? (deletionLoading
                ? (language === "en" ? "Deleting…" : "Eliminando…")
                : (language === "en" ? "Delete" : "Eliminar"))
            : confirmDialog?.confirmText || "Confirmar"
        }
        cancelText={confirmDialog?.cancelText || "Cancelar"}
        confirmColor={confirmDialog?.confirmColor || "#DC2626"}
      >
        {confirmDialog?.requiresPassword ? (
          <div className="mt-2 space-y-3">
            <div>
              <label className="block text-sm mb-1" style={{ color: "#555" }}>
                {language === "en" ? "Reason for leaving (optional)" : "Motivo (opcional)"}
              </label>
              <select
                value={deleteReasonCode}
                onChange={(e) => setDeleteReasonCode(e.target.value)}
                className="w-full rounded-lg px-3 py-2"
                style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }}
              >
                <option value="">
                  {language === "en" ? "Prefer not to say" : "Prefiero no decirlo"}
                </option>
                {DELETION_REASONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {language === "en" ? r.en : r.es}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={deleteReasonText}
              onChange={(e) => setDeleteReasonText(e.target.value)}
              placeholder={language === "en" ? "Additional comments (optional)" : "Comentarios adicionales (opcional)"}
              rows={2}
              maxLength={1000}
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }}
            />
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => { setDeletePassword(e.target.value); if (deleteError) setDeleteError(""); }}
              placeholder={language === "en" ? "Password" : "Contraseña"}
              className="w-full rounded-lg px-3 py-2"
              style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }}
            />
            {deleteError ? (
              <p className="mt-1 text-sm" style={{ color: "#B91C1C" }}>{deleteError}</p>
            ) : null}
          </div>
        ) : (
          confirmDialog?.children
        )}
      </ConfirmDialog>
    </div>
  );
}
