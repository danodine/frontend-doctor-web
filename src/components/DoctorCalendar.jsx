// src/components/DoctorCalendar.jsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  addMinutes,
  addDays,
  isToday,
} from "date-fns";
import { es as dateFnsEsLocale } from "date-fns/locale/es";
import { enUS as dateFnsEnLocale } from "date-fns/locale/en-US";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchAppointments,
  updateAppointment as updateAppt,
  createAppointment as createAppt,
  deleteAppointment as deleteAppt,
  patchAppointmentLocally,
} from "../redux/slices/appointmentsSlice";
import { getScheduledVideoCallsInRange } from "../services/videoCall/scheduledVideoCallService";
import { fetchDoctorMe, fetchClinics } from "../redux/slices/doctorSlice";
import api from "../utils/axiosInstance";
import { getInitials } from "../utils/helpers";
import { parseUTC } from "../utils/dateUtils";
import { useTranslation } from "../hooks/useTranslation";
import CustomResourceCalendar from "./CustomResourceCalendar";
import MiniMonthCalendar from "./MiniMonthCalendar";
import Toast, { useToast } from "./ui/Toast";
import { getUserFacingErrorMessage, isValidEmail, EMAIL_INVALID_MESSAGE } from "../utils/errorMessages";
import ConfirmDialog from "./ui/ConfirmDialog";
import VideoCallButton from "./VideoCall/VideoCallButton";

const DURATION_OPTIONS = [5, 10, 15, 20, 25, 30, 45, 60, 75, 90, 120];

const toEvent = (appt, resourceId) => {
  const rawStart =
    appt.start ||
    appt.startTime ||
    appt.startAt ||
    appt.startDate ||
    appt.dateTime ||
    appt.date ||
    appt.scheduledStart ||
    appt.scheduledAt;
  if (!rawStart) return null;
  const start = parseUTC(rawStart);
  if (Number.isNaN(start.getTime())) return null;
  const duration =
    appt.duration ||
    appt.defaultDurationMinutes ||
    appt.appointmentType?.defaultDurationMinutes ||
    appt.appointmentType?.durationMinutes ||
    30;
  const rawEnd =
    appt.end ||
    appt.endTime ||
    appt.endAt ||
    appt.endDate ||
    appt.scheduledEnd;
  const end = rawEnd ? parseUTC(rawEnd) : addMinutes(start, duration);
  if (Number.isNaN(end.getTime())) return null;

  // Determine resource ID - use clinic for doctors, doctor for secretaries
  const eventResourceId =
    resourceId ||
    appt.clinic?._id ||
    appt.clinicId ||
    appt.doctor?._id ||
    appt.doctorId;

  return {
    id: appt._id || `${start.toISOString()}-${appt.patient?._id || "appt"}`,
    title:
      appt.appointmentType?.name ||
      appt.guestPatient?.fullName ||
      appt.patient?.fullName ||
      appt.patientName ||
      "Cita",
    start: start.toISOString(),
    end: end.toISOString(),
    resourceId: eventResourceId,
    extendedProps: {
    resource: appt,
    },
  };
};

const scheduledVideoCallToEvent = (call, resourceId, actualResourceId) => {
  const start = parseUTC(call.scheduledStart);
  const end = call.scheduledEnd ? parseUTC(call.scheduledEnd) : addMinutes(start, 30);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const participantName =
    call.patient?.firstName && call.patient?.lastName
      ? `${call.patient.firstName} ${call.patient.lastName}`.trim()
      : call.patient?.fullName || call.patient?.email
      ? call.patient.fullName || call.patient.email
      : call.guestPatient?.fullName || call.guestPatient?.name || call.guestPatient?.email
      ? (call.guestPatient.fullName || call.guestPatient.name || call.guestPatient.email)
      : null;
  return {
    id: `video-${call._id}`,
    title: call.title || "Video call",
    start: start.toISOString(),
    end: end.toISOString(),
    resourceId,
    extendedProps: {
      resource: call,
      isScheduledVideoCall: true,
      actualResourceId: actualResourceId || resourceId,
    },
    _participantName: participantName,
  };
};

function findOverlap(target, events, { excludeId } = {}) {
  const { start, end } = target;
  for (const e of events) {
    if (excludeId && e.id === excludeId) continue;
    if (start < e.end && end > e.start) return e;
  }
  return null;
}

const fmtRange = (d1, d2) => `${format(d1, "HH:mm")}–${format(d2, "HH:mm")}`;

const statusClasses = {
  confirmed: "bg-emerald-100 border-emerald-400 text-emerald-800",
  scheduled: "bg-indigo-100 border-indigo-400 text-indigo-800",
  pending: "bg-amber-100 border-amber-400 text-amber-900",
  reserved: "bg-amber-100 border-amber-400 text-amber-900",
  cancelled:
    "bg-rose-100 border-rose-400 text-rose-700 line-through opacity-70",
};

function Modal({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6 md:p-8"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-white/95 px-4 py-8 sm:px-8 sm:py-12 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function AppointmentForm({
  initial,
  defaultStart,
  defaultEnd,
  doctorId,
  appointmentTypes,
  requireOverride,
  selectedClinic,
  clinics,
  otherAppointmentsOnDay = [],
  onSaved,
  onClose,
  onDirtyChange,
}) {
  const dispatch = useDispatch();
  const { toast, showToast, hideToast } = useToast();
  const [patientId, setPatientId] = useState(initial?.patient?._id || "");
  const [documentId, setDocumentId] = useState(
    initial?.patient?.documentId || ""
  );
  const [patientName, setPatientName] = useState(
    initial?.patient?.fullName || ""
  );
  const [patientEmail, setPatientEmail] = useState(
    initial?.patient?.email || ""
  );
  const [patientPhone, setPatientPhone] = useState(
    initial?.patient?.phone || ""
  );
  const [patientResults, setPatientResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const [guestName, setGuestName] = useState(
    initial?.guestPatient?.fullName || ""
  );
  const [guestEmail, setGuestEmail] = useState(
    initial?.guestPatient?.email || ""
  );
  const [guestPhone, setGuestPhone] = useState(
    initial?.guestPatient?.phone || ""
  );
  const [appointmentTypeId, setAppointmentTypeId] = useState(
    initial?.appointmentType?._id || ""
  );
  // Modality for NEW appointments: 'in_person' (a clinic/consultorio) or
  // 'video_call' (a video appointment — replaces the old separate video-call
  // scheduling). The backend gates video by the doctor's videoCallsEnabled.
  const [modality, setModality] = useState(
    initial?.isOnline ? "video_call" : "in_person"
  );
  const isVideo = modality === "video_call";
  const [formClinicId, setFormClinicId] = useState(
    initial?.clinic?._id || initial?.clinicId || selectedClinic || ""
  );
  const [reason, setReason] = useState(initial?.reason || "");
  const initialDuration =
    initial?.duration ||
    (initial?.start && initial?.end
      ? Math.max(
          5,
          Math.round((parseUTC(initial.end) - parseUTC(initial.start)) / 60000)
        )
      : null);
  const [duration, setDuration] = useState(
    initialDuration ??
      (defaultStart != null && defaultEnd != null
        ? Math.max(5, Math.round((defaultEnd - defaultStart) / 60000))
        : 30)
  );
  const [start, setStart] = useState(() => {
    const raw = initial?.start ?? initial?.dateTime;
    if (raw != null && raw !== "") {
      const d = parseUTC(raw);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return defaultStart ?? null;
  });
  const [overridePwd, setOverridePwd] = useState("");
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [reservationGroupId, setReservationGroupId] = useState(null);
  const [reservationExpiresAt, setReservationExpiresAt] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(600);
  const [reservingSlots, setReservingSlots] = useState(false);
  const [hasSchedules, setHasSchedules] = useState(true); // Assume true initially
  const [checkingSchedules, setCheckingSchedules] = useState(false);
  const [maxReservedMinutes, setMaxReservedMinutes] = useState(60); // Backend may reserve fewer slots when partial overlap; cap duration to this

  useEffect(() => {
    if (typeof onDirtyChange !== "function") return;
    const hasData = !!(
      (documentId && documentId.trim()) ||
      (guestName && guestName.trim()) ||
      (guestEmail && guestEmail.trim()) ||
      (guestPhone && guestPhone.trim()) ||
      patientId ||
      appointmentTypeId ||
      start ||
      (reason && reason.trim()) ||
      (requireOverride && overridePwd && overridePwd.trim())
    );
    onDirtyChange(hasData);
  }, [
    onDirtyChange,
    documentId,
    guestName,
    guestEmail,
    guestPhone,
    patientId,
    appointmentTypeId,
    start,
    reason,
    requireOverride,
    overridePwd,
  ]);
  const reservingRef = useRef(false); // Prevent duplicate reservation calls
  const lastReservationTimeRef = useRef(null); // Track last reservation time to avoid duplicates
  const lastReservedSlotKeyRef = useRef(null); // 10-min slot key: only call reserve when slot changes
  const reservationGroupIdRef = useRef(null);
  const isCreateModeRef = useRef(true);
  reservationGroupIdRef.current = reservationGroupId;
  isCreateModeRef.current = !initial?._id;

  // Max duration when editing: do not extend into another appointment's time
  const maxDurationFromOtherAppts = useMemo(() => {
    if (!initial?._id || !otherAppointmentsOnDay?.length || !start) return 120;
    const startMs = start.getTime();
    const dayStart = startOfDay(start).getTime();
    const others = otherAppointmentsOnDay
      .filter((a) => (a._id || a.id) !== (initial._id || initial.id))
      .map((a) => ({ start: parseUTC(a.start || a.startTime || a.dateTime) }))
      .filter((a) => !Number.isNaN(a.start.getTime()) && startOfDay(a.start).getTime() === dayStart && a.start.getTime() > startMs)
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    if (others.length === 0) return 120;
    const firstNextStart = others[0].start.getTime();
    const minutesUntil = Math.floor((firstNextStart - startMs) / 60000);
    return Math.max(5, Math.min(120, minutesUntil));
  }, [initial?._id, initial?.id, otherAppointmentsOnDay, start]);

  const maxDuration = initial?._id ? maxDurationFromOtherAppts : maxReservedMinutes;
  const durationOptions = useMemo(
    () => DURATION_OPTIONS.filter((m) => m <= maxDuration),
    [maxDuration]
  );

  const isPastDate = start != null && start < new Date();

  useEffect(() => {
    if (duration > maxDuration) setDuration(maxDuration);
  }, [maxDuration, duration]);

  // Release reserved slots when form is closed without saving (unmount)
  useEffect(() => {
    return () => {
      if (isCreateModeRef.current && reservationGroupIdRef.current) {
        api
          .delete(`/appointments/reservations/${reservationGroupIdRef.current}`)
          .catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const loadPatients = async () => {
      if (!documentId || documentId.trim().length < 3) {
        setPatientResults([]);
        return;
      }
      setIsSearching(true);
      try {
        const { data } = await api.get(`/patients/search`, {
          params: { documentId: documentId.trim() },
        });
        const list = data?.data?.patients || data?.patients || [];
        setPatientResults(Array.isArray(list) ? list : []);
      } catch (err) {
        setPatientResults([]);
      } finally {
        setIsSearching(false);
      }
    };

    const t = setTimeout(loadPatients, 300);
    return () => clearTimeout(t);
  }, [documentId]);

  // Check if doctor has schedules (only for new appointments)
  useEffect(() => {
    if (initial?._id || !doctorId) return; // Don't check when editing existing appointment or if no doctor
    
    const checkSchedules = async () => {
      setCheckingSchedules(true);
      try {
        const { data } = await api.get("/schedules/me");
        const list = data?.data?.schedules || data?.schedules || data?.data || data || [];
        setHasSchedules(Array.isArray(list) && list.length > 0);
      } catch (err) {
        // If error, assume no schedules
        setHasSchedules(false);
      } finally {
        setCheckingSchedules(false);
      }
    };
    
    checkSchedules();
  }, [doctorId, initial]);

  // Reserve slots when 10-minute slot changes (only for new appointments). Backend rounds to 10 min and replaces caller's previous reservation for same doctor/date.
  useEffect(() => {
    if (initial?._id || !doctorId || !start || !hasSchedules) return; // Don't reserve when editing existing appointment, or if no doctor/time/schedules
    
    // Only reserve if time is in the future
    if (start <= new Date()) return;
    
    // 10-minute slot key: only call reserve when user moves to a different slot (avoids a call on every digit change)
    const slotKey = Math.floor(start.getTime() / 600000) * 600000; // 10 min = 600000 ms
    if (reservingRef.current || lastReservedSlotKeyRef.current === slotKey) {
      return;
    }
    
    const startTimeISO = start.toISOString();
    const reserveSlots = async () => {
      // Prevent duplicate calls
      if (reservingRef.current) {
        return;
      }
      
      reservingRef.current = true;
      lastReservationTimeRef.current = startTimeISO;
      setReservingSlots(true);
      
      try {
        // Ensure doctorId is a string
        const doctorIdValue = typeof doctorId === 'string' 
          ? doctorId 
          : (doctorId?._id || doctorId?.id);
        
        if (!doctorIdValue || typeof doctorIdValue !== 'string') {
          console.error("[AppointmentForm] Invalid doctorId:", doctorId);
          showToast("Error: ID de doctor inválido", "error");
          return;
        }
        
        // Ensure startTime is a valid Date and convert to ISO string
        if (!(start instanceof Date) || isNaN(start.getTime())) {
          console.error("[AppointmentForm] Invalid start time:", start);
          showToast("Error: Fecha de inicio inválida", "error");
          return;
        }
        
        const payload = {
          doctorId: doctorIdValue,
          startTime: startTimeISO,
        };
        
        // Only add clinicId if it's a valid non-empty string
        if (formClinicId && typeof formClinicId === 'string' && formClinicId.trim()) {
          payload.clinicId = formClinicId.trim();
        }
        
        
        // Clear any existing reservation before making a new one
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        
        const { data } = await api.post("/appointments/reserve-slots", payload);
        const reservation = data?.data?.reservation || data?.reservation;
        
        
        if (reservation?.reservationGroupId) {
          lastReservedSlotKeyRef.current = slotKey;
          setReservationGroupId(reservation.reservationGroupId);
          setReservationExpiresAt(parseUTC(reservation.expiresAt));
          setTimeRemaining(Math.max(0, Math.floor((parseUTC(reservation.expiresAt) - Date.now()) / 1000)));
          const reservedMins = reservation.reservedMinutes ?? (reservation.slotsReserved != null ? reservation.slotsReserved * 10 : 60);
          setMaxReservedMinutes(Math.max(5, Math.min(120, reservedMins)));
        } else {
          console.warn("[AppointmentForm] Reservation response missing reservationGroupId:", reservation);
        }
      } catch (err) {
        const errorMsg = getUserFacingErrorMessage(err, "Error al reservar el horario.");
        const errorStatus = err?.response?.status;
        const errorData = err?.response?.data;
        
        console.error("[AppointmentForm] Reservation error:", {
          status: errorStatus,
          message: errorMsg,
          data: errorData,
          payload: { doctorId: typeof doctorId === 'string' ? doctorId : (doctorId?._id || doctorId?.id), startTime: startTimeISO, clinicId: formClinicId }
        });
        
        // Slot not available: another appointment or final reservation is there — show warning and do not retry this slot
        const errorLower = (typeof errorMsg === 'string' ? errorMsg : '').toLowerCase();
        const isSlotNotAvailable = errorLower.includes("start slot is not available") || errorLower.includes("requested start slot is not available") || errorLower.includes("slot is not available");
        if (isSlotNotAvailable) {
          showToast("Este horario no está disponible. Ya hay otra cita o reserva.", "warning");
          lastReservedSlotKeyRef.current = slotKey; // Do not request reserve again for this slot
        } else if (errorLower.includes("schedule") || errorLower.includes("horario") || 
            errorLower.includes("working hours") || errorLower.includes("horarios de trabajo")) {
          setHasSchedules(false);
          showToast("No hay horarios configurados para este doctor. Por favor, configura los horarios de trabajo primero.", "error");
          lastReservedSlotKeyRef.current = null;
        } else {
          showToast(errorMsg, "error");
          lastReservedSlotKeyRef.current = null;
        }
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        setMaxReservedMinutes(60);
        lastReservationTimeRef.current = null;
      } finally {
        setReservingSlots(false);
        reservingRef.current = false;
      }
    };
    
    // Debounce reservation call (higher delay for date/time picker changes that cross many 10-min slots)
    const RESERVE_DEBOUNCE_MS = 800;
    const timer = setTimeout(reserveSlots, RESERVE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      // Don't reset reservingRef here as the async function handles it
    };
  }, [start, doctorId, formClinicId, initial, hasSchedules, showToast]);

  // Countdown timer for reservation
  useEffect(() => {
    if (!reservationExpiresAt) return;
    
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((reservationExpiresAt - Date.now()) / 1000));
      setTimeRemaining(remaining);
      
      if (remaining === 0) {
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        setMaxReservedMinutes(60);
        lastReservedSlotKeyRef.current = null; // Allow reserve again for same or other slot
        showToast("La reserva ha expirado. Por favor, selecciona un nuevo horario.", "error");
      }
    }, 1000);
    
    return () => clearInterval(interval);
  }, [reservationExpiresAt]);

  const save = async () => {
    if (!appointmentTypeId) {
      showToast("Seleccione el tipo de cita.", "error");
      return;
    }
    if (!start) {
      showToast("Seleccione fecha y hora.", "error");
      return;
    }
    if (isPastDate) {
      showToast("La fecha y hora no pueden ser en el pasado.", "error");
      return;
    }
    if (!patientId) {
      if (!documentId.trim() || !guestName.trim()) {
        showToast("Ingrese documento y nombre del paciente.", "error");
        return;
      }
      if (!guestEmail.trim() || !guestPhone.trim()) {
        showToast("Complete el email y teléfono del paciente.", "error");
        return;
      }
      if (!isValidEmail(guestEmail)) {
        showToast(EMAIL_INVALID_MESSAGE, "error");
        return;
      }
      if (guestPhone.replace(/\D/g, "").length < 7) {
        showToast("El teléfono debe tener al menos 7 dígitos.", "error");
        return;
      }
    }
    if (requireOverride && !overridePwd.trim()) {
      showToast(
        "Esta cita está fuera del horario laboral. Ingrese la clave del doctor para continuar.",
        "error"
      );
      return;
    }
    setSaving(true);
    try {
      if (initial?._id) {
        // Editing existing appointment (initial is the appointment object)
        const doctorIdValue = typeof doctorId === 'string'
          ? doctorId
          : (doctorId?._id || doctorId?.id || null);
        const startISO = start.toISOString();
        const endISO = addMinutes(start, Number(duration)).toISOString();
        dispatch(patchAppointmentLocally({ id: initial._id, start: startISO, end: endISO }));
        const updated = await dispatch(
          updateAppt({
            id: initial._id,
            start: startISO,
            end: endISO,
            reason: reason || undefined,
            doctorId: doctorIdValue || undefined,
            overridePassword: requireOverride ? overridePwd : undefined,
          })
        ).unwrap();
        if (updated?.status === "pending") {
          showToast(
            "Cita actualizada. El paciente fue notificado y debe aprobar el cambio.",
            "info"
          );
        }
      } else {
        // Check if reservation is still valid (only for new appointments)
        if (!reservationGroupId) {
          showToast("La reserva ha expirado. Por favor, espera a que se complete la nueva reserva.", "error");
          setSaving(false);
          return;
        }
        
        // Ensure doctorId is a string, not an object
        const doctorIdValue = typeof doctorId === 'string' 
          ? doctorId 
          : (doctorId?._id || doctorId?.id || null);
        
        if (!doctorIdValue) {
          showToast("Error: No se pudo identificar el doctor.", "error");
          setSaving(false);
          return;
        }
        
        // Build payload and remove undefined values
        const payload = {
          doctorId: doctorIdValue,
          appointmentTypeId,
          start: start.toISOString(),
          end: addMinutes(start, Number(duration)).toISOString(),
          reservationGroupId, // Include reservation group ID
        };
        
        if (patientId) {
          payload.patientId = patientId;
        } else {
          payload.guestPatient = {
            fullName: guestName,
            email: guestEmail,
            phone: guestPhone,
            documentId: documentId.trim(),
          };
        }
        
        if (reason && reason.trim()) {
          payload.reason = reason.trim();
        }

        // Always send the modality so the backend never has to guess (types
        // that allow both require it). Video → no clinic; in-person → attach the
        // chosen clinic (consultorio) if any.
        payload.modality = modality;
        if (!isVideo && formClinicId && formClinicId !== "ALL") {
          payload.clinicId = formClinicId;
        }

        if (requireOverride && overridePwd) {
          payload.overridePassword = overridePwd;
        }
        
        
        await dispatch(createAppt(payload)).unwrap();
        // Clear reservation immediately so remaining reserved slots are freed in the UI
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        // Refetch before closing so the new appointment is in the calendar and draggable/resizable right away
        const saved = onSaved?.();
        if (saved && typeof saved.then === "function") await saved;
      }
      onClose({ skipUnsavedCheck: true });
    } catch (err) {
      // dispatch(...).unwrap() throws the rejectWithValue payload directly (a string) on thunk failure,
      // not an axios error — so check for that shape before falling back to raw-error extraction.
      const errorMessage = typeof err === "string"
        ? err
        : getUserFacingErrorMessage(err, "No se pudo guardar la cita. Verifique y vuelva a intentar.");
      showToast(errorMessage, "error");
      if (initial?._id) {
        const saved = onSaved?.();
        if (saved && typeof saved.then === "function") await saved;
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initial?._id) return;
    setDeleting(true);
    try {
      await dispatch(deleteAppt({ id: initial._id, cancellationReason: cancelReason.trim() })).unwrap();
      const saved = onSaved?.();
      if (saved && typeof saved.then === "function") await saved;
      onClose({ skipUnsavedCheck: true });
    } catch (err) {
      const errorMessage = typeof err === "string"
        ? err
        : getUserFacingErrorMessage(err, "No se pudo cancelar la cita. Intente nuevamente.");
      showToast(errorMessage, "error");
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
        <div>
      <h2 className="mb-3 text-xl font-semibold" style={{ color: "#1C1C1E" }}>
        {initial?._id ? "Editar cita" : "Nueva cita"}
      </h2>

      {!initial?._id && !hasSchedules && !checkingSchedules && (
        <div className="mb-4 rounded-2xl bg-amber-50/90 p-4 shadow-md border" style={{ borderColor: "#F59E0B" }}>
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <div className="font-semibold text-sm mb-1" style={{ color: "#92400E" }}>
                ⚠️ Horarios no configurados
              </div>
              <div className="text-sm" style={{ color: "#78350F" }}>
                Este doctor no tiene horarios de trabajo configurados. Por favor, configura los horarios en la página de perfil antes de crear citas.
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <div
          className="mb-3 text-sm font-semibold"
          style={{ color: "#1C1C1E" }}
        >
          Datos del paciente
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Documento del paciente
          </label>
            <div className="relative">
          <input
                className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
                style={{ color: "#1C1C1E" }}
                value={documentId}
                onChange={(e) => {
                  setDocumentId(e.target.value);
                  setShowPatientDropdown(true);
                  setPatientId("");
                  setPatientName("");
                  setPatientEmail("");
                  setPatientPhone("");
                }}
                onFocus={() => setShowPatientDropdown(true)}
              />
              {showPatientDropdown && (
                <div className="absolute z-20 mt-2 w-full rounded-xl bg-white shadow-lg">
                  {isSearching && (
                    <div
                      className="px-3 py-2 text-sm"
                      style={{ color: "#555" }}
                    >
                      Buscando...
        </div>
      )}
                  {!isSearching &&
                    patientResults.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => {
                          setPatientId(p._id);
                          setDocumentId(p.documentId || documentId);
                          setPatientName(p.fullName || "");
                          setPatientEmail(p.email || "");
                          setPatientPhone(p.phone || "");
                          setShowPatientDropdown(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50"
                        style={{ color: "#1C1C1E" }}
                      >
                        {p.documentId} - {p.fullName}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
        <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Nombre del paciente
          </label>
          <input
              className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={patientId ? patientName : guestName}
              readOnly={!!patientId}
              onChange={(e) => setGuestName(e.target.value)}
          />
        </div>
        <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Email del paciente
            </label>
            <input
              type="email"
              className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={patientId ? patientEmail : guestEmail}
              readOnly={!!patientId}
              onChange={(e) => setGuestEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Teléfono del paciente
            </label>
            <input
              type="tel"
              className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={patientId ? patientPhone : guestPhone}
              readOnly={!!patientId}
              onChange={(e) => setGuestPhone(e.target.value)}
            />
          </div>
        </div>

        {!patientId &&
          documentId.trim().length >= 3 &&
          patientResults.length === 0 && (
            <div
              className="mt-3 rounded-xl bg-amber-50/90 px-3 py-2 text-sm shadow-sm"
              style={{ color: "#92400e" }}
            >
              No encontramos un paciente registrado con este documento. Puedes
              crear esta cita como paciente invitado completando los datos.
            </div>
          )}
      </div>

      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <div
          className="mb-3 text-sm font-semibold"
          style={{ color: "#1C1C1E" }}
        >
          Detalle de la cita
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Tipo de cita
            </label>
            <select
              className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={appointmentTypeId}
              onChange={(e) => setAppointmentTypeId(e.target.value)}
            >
              <option value="">Seleccione un tipo</option>
              {(appointmentTypes || []).map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
            Duración (minutos)
          </label>
          <select
              className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
            value={Math.min(duration, maxDuration)}
            onChange={(e) => setDuration(Number(e.target.value))}
          >
            {durationOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
            Fecha y hora
          </label>
          <input
            type="datetime-local"
              className={`w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md ${isPastDate ? "border-2 border-amber-500" : ""}`}
              style={{ color: "#1C1C1E", ...(isPastDate ? { borderColor: "#F59E0B" } : {}) }}
            value={start ? format(start, "yyyy-MM-dd'T'HH:mm") : ""}
            onChange={(e) => {
              const v = e.target.value;
              setStart(v ? new Date(v) : null);
            }}
            step={300}
          />
          {isPastDate && (
            <p className="mt-1 text-sm font-medium" style={{ color: "#B45309" }}>
              La fecha y hora no pueden ser en el pasado.
            </p>
          )}
          {reservationExpiresAt && !initial?._id && start && (
            <div className="mt-2 rounded-xl bg-blue-50/90 px-3 py-2 text-sm shadow-sm" style={{ color: "#1e40af" }}>
              {reservingSlots ? (
                "Reservando horario..."
              ) : (
                `Horario reservado. Tiempo restante: ${Math.floor(timeRemaining / 60)}:${(timeRemaining % 60).toString().padStart(2, '0')}`
              )}
        </div>
          )}
        </div>
          {/* Modality toggle (new appointments only): in-person vs video call. */}
          {!initial?._id && (
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm" style={{ color: "#555" }}>
                Modalidad
              </label>
              <div className="flex gap-2">
                {[
                  { key: "in_person", label: "En consultorio" },
                  { key: "video_call", label: "Videollamada" },
                ].map((opt) => {
                  const active = modality === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setModality(opt.key)}
                      className="flex-1 rounded-xl px-3 py-2 text-sm font-medium shadow-sm transition-shadow focus:outline-none"
                      style={{
                        backgroundColor: active ? "rgba(112,193,227,0.35)" : "#fff",
                        color: active ? "#1C1C1E" : "#555",
                        border: active
                          ? "1px solid rgba(112,193,227,0.8)"
                          : "1px solid #E5E7EB",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {isVideo && (
                <p className="mt-1 text-xs" style={{ color: "#555" }}>
                  Se generará una sala de video para que el paciente y el médico se unan.
                </p>
              )}
            </div>
          )}
          {/* Clinic (consultorio) only applies to in-person appointments. */}
          {!isVideo && clinics && clinics.length > 0 && (
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm" style={{ color: "#555" }}>
                Clínica (opcional)
              </label>
              <select
                className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
                style={{ color: "#1C1C1E" }}
                value={formClinicId}
                onChange={(e) => setFormClinicId(e.target.value)}
              >
                <option value="">Sin clínica específica</option>
                {clinics.map((clinic) => (
                  <option key={clinic._id} value={clinic._id}>
                    {clinic.name || clinic._id}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <label className="mb-1 block text-sm" style={{ color: "#555" }}>
          Motivo (opcional)
        </label>
        <input
          className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
          style={{ color: "#1C1C1E" }}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo de la cita"
        />
      </div>

      {requireOverride && (
        <div className="mb-4 rounded-2xl bg-rose-50/90 p-4 shadow-md">
          <div
            className="mb-1 text-sm font-medium"
            style={{ color: "#991b1b" }}
          >
            Fuera del horario laboral
          </div>
          <input
            type="password"
            className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
            style={{ color: "#1C1C1E" }}
            placeholder="Clave del doctor (requerida)"
            value={overridePwd}
            onChange={(e) => setOverridePwd(e.target.value)}
          />
          <p className="mt-1 text-xs" style={{ color: "#991b1b" }}>
            * La clave será verificada por el servidor.
          </p>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="mb-4 rounded-2xl bg-rose-50/90 p-4 shadow-md">
          <div
            className="mb-2 text-sm font-medium"
            style={{ color: "#991b1b" }}
          >
            ¿Está seguro de eliminar esta cita?
          </div>
          <p className="mb-3 text-xs" style={{ color: "#991b1b" }}>
            La cita será eliminada y no aparecerá en el calendario.
          </p>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Motivo de la eliminación (obligatorio)"
            rows={2}
            maxLength={300}
            className="mb-3 w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-rose-200"
            style={{ borderColor: "#FCA5A5", color: "#1C1C1E" }}
          />
          {!cancelReason.trim() && (
            <p className="mb-3 text-xs" style={{ color: "#991b1b" }}>
              Escribe el motivo para poder eliminar la cita.
            </p>
          )}
          <div className="flex gap-2">
        <button
              type="button"
              onClick={() => setShowDeleteConfirm(false)}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              style={{ color: "#1C1C1E" }}
            >
              No eliminar
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || !cancelReason.trim()}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              style={{ color: "#991b1b" }}
            >
              {deleting ? "Eliminando…" : "Eliminar cita"}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {initial?._id && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={saving || deleting}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              style={{ color: "#991b1b" }}
            >
              Eliminar cita
            </button>
          )}
          {initial?._id && initial?.isOnline && (
            <VideoCallButton appointment={initial} size="md" />
          )}
        </div>
        <div className="flex gap-2 ml-auto">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || deleting}
            className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
            style={{ color: "#1C1C1E" }}
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={saving || deleting}
          onClick={save}
            className="rounded-xl px-4 py-2 text-sm font-medium shadow-md transition-shadow hover:shadow-lg disabled:opacity-60"
            style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
        >
          {saving ? "Guardando…" : "Guardar"}
        </button>
      </div>
      </div>
      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}

// Secretary Appointment Form - with doctor selection
function SecretaryAppointmentForm({
  initial,
  defaultStart,
  defaultEnd,
  secretaryDoctors,
  appointmentTypes,
  requireOverride,
  otherAppointmentsOnDay = [],
  onSaved,
  onClose,
  onDirtyChange,
}) {
  const dispatch = useDispatch();
  const { toast, showToast, hideToast } = useToast();
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    initial?.doctor?._id || initial?.doctorId || ""
  );
  const [patientId, setPatientId] = useState(initial?.patient?._id || "");
  const [documentId, setDocumentId] = useState(
    initial?.patient?.documentId || ""
  );
  const [patientName, setPatientName] = useState(
    initial?.patient?.fullName || ""
  );
  const [patientEmail, setPatientEmail] = useState(
    initial?.patient?.email || ""
  );
  const [patientPhone, setPatientPhone] = useState(
    initial?.patient?.phone || ""
  );
  const [patientResults, setPatientResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const [guestName, setGuestName] = useState(
    initial?.guestPatient?.fullName || ""
  );
  const [guestEmail, setGuestEmail] = useState(
    initial?.guestPatient?.email || ""
  );
  const [guestPhone, setGuestPhone] = useState(
    initial?.guestPatient?.phone || ""
  );
  const [appointmentTypeId, setAppointmentTypeId] = useState(
    initial?.appointmentType?._id || ""
  );
  // Modality for NEW appointments: 'in_person' (a consultorio) or 'video_call'
  // (a video appointment). Backend gates video by the doctor's videoCallsEnabled.
  const [modality, setModality] = useState(
    initial?.isOnline ? "video_call" : "in_person"
  );
  const isVideo = modality === "video_call";
  const [reason, setReason] = useState(initial?.reason || "");
  const initialDuration =
    initial?.duration ||
    (initial?.start && initial?.end
      ? Math.max(
          5,
          Math.round((parseUTC(initial.end) - parseUTC(initial.start)) / 60000)
        )
      : null);
  const [duration, setDuration] = useState(
    initialDuration ??
      (defaultStart != null && defaultEnd != null
        ? Math.max(5, Math.round((defaultEnd - defaultStart) / 60000))
        : 30)
  );
  const [start, setStart] = useState(() => {
    const raw = initial?.start ?? initial?.dateTime;
    if (raw != null && raw !== "") {
      const d = parseUTC(raw);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return defaultStart ?? null;
  });
  const [overridePwd, setOverridePwd] = useState("");
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [reservationGroupId, setReservationGroupId] = useState(null);
  const [reservationExpiresAt, setReservationExpiresAt] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(600);
  const [reservingSlots, setReservingSlots] = useState(false);
  const [hasSchedules, setHasSchedules] = useState(true); // Assume true initially
  const [checkingSchedules, setCheckingSchedules] = useState(false);
  const [maxReservedMinutes, setMaxReservedMinutes] = useState(60);
  const reservingRef = useRef(false);
  const lastReservationTimeRef = useRef(null);
  const lastReservedSlotKeyRef = useRef(null); // 10-min slot key: only call reserve when slot changes
  const reservationGroupIdRef = useRef(null);
  const isCreateModeRef = useRef(true);
  reservationGroupIdRef.current = reservationGroupId;
  isCreateModeRef.current = !initial?._id;

  const maxDurationFromOtherAppts = useMemo(() => {
    if (!initial?._id || !otherAppointmentsOnDay?.length || !start) return 120;
    const startMs = start.getTime();
    const dayStart = startOfDay(start).getTime();
    const others = otherAppointmentsOnDay
      .filter((a) => (a._id || a.id) !== (initial._id || initial.id))
      .map((a) => ({ start: parseUTC(a.start || a.startTime || a.dateTime) }))
      .filter((a) => !Number.isNaN(a.start.getTime()) && startOfDay(a.start).getTime() === dayStart && a.start.getTime() > startMs)
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    if (others.length === 0) return 120;
    const minutesUntil = Math.floor((others[0].start.getTime() - startMs) / 60000);
    return Math.max(5, Math.min(120, minutesUntil));
  }, [initial?._id, initial?.id, otherAppointmentsOnDay, start]);

  const maxDuration = initial?._id ? maxDurationFromOtherAppts : maxReservedMinutes;
  const durationOptions = useMemo(
    () => DURATION_OPTIONS.filter((m) => m <= maxDuration),
    [maxDuration]
  );

  const isPastDate = start != null && start < new Date();

  useEffect(() => {
    if (duration > maxDuration) setDuration(maxDuration);
  }, [maxDuration, duration]);

  // Release reserved slots when form is closed without saving (unmount)
  useEffect(() => {
    return () => {
      if (isCreateModeRef.current && reservationGroupIdRef.current) {
        api
          .delete(`/appointments/reservations/${reservationGroupIdRef.current}`)
          .catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (typeof onDirtyChange !== "function") return;
    const hasData = !!(
      (selectedDoctorId && selectedDoctorId.trim()) ||
      (documentId && documentId.trim()) ||
      (guestName && guestName.trim()) ||
      (guestEmail && guestEmail.trim()) ||
      (guestPhone && guestPhone.trim()) ||
      patientId ||
      appointmentTypeId ||
      start ||
      (reason && reason.trim()) ||
      (requireOverride && overridePwd && overridePwd.trim())
    );
    onDirtyChange(hasData);
  }, [
    onDirtyChange,
    selectedDoctorId,
    documentId,
    guestName,
    guestEmail,
    guestPhone,
    patientId,
    appointmentTypeId,
    start,
    reason,
    requireOverride,
    overridePwd,
  ]);

  const [selectedDoctorTypes, setSelectedDoctorTypes] = useState([]);
  const [selectedDoctorClinics, setSelectedDoctorClinics] = useState([]);
  const [selectedClinicId, setSelectedClinicId] = useState(
    initial?.clinic?._id || initial?.clinicId || ""
  );
  
  // Fetch appointment types when doctor changes
  useEffect(() => {
    if (!selectedDoctorId) {
      setSelectedDoctorTypes([]);
      return;
    }
    
    const fetchTypes = async () => {
      try {
        const { data } = await api.get(`/appointment-types/doctor/${selectedDoctorId}`);
        const list =
          data?.data?.appointmentTypes ||
          data?.appointmentTypes ||
          data?.data ||
          data ||
          [];
        setSelectedDoctorTypes(Array.isArray(list) ? list : []);
      } catch (err) {
        setSelectedDoctorTypes([]);
      }
    };
    
    fetchTypes();
  }, [selectedDoctorId]);

  // Fetch clinics when doctor changes
  useEffect(() => {
    if (!selectedDoctorId) {
      setSelectedDoctorClinics([]);
      setSelectedClinicId(""); // Reset clinic when doctor changes
      return;
    }
    
    const fetchClinics = async () => {
      try {
        const { data } = await api.get(`/doctors/${selectedDoctorId}/clinics`);
        const list =
          data?.data?.clinics ||
          data?.clinics ||
          data?.data ||
          data ||
          [];
        setSelectedDoctorClinics(Array.isArray(list) ? list : []);
      } catch (err) {
        setSelectedDoctorClinics([]);
      }
    };
    
    fetchClinics();
  }, [selectedDoctorId]);

  // Check if selected doctor has schedules (only for new appointments)
  useEffect(() => {
    if (initial?._id || !selectedDoctorId) return; // Don't check when editing existing appointment or if no doctor
    
    const checkSchedules = async () => {
      setCheckingSchedules(true);
      try {
        const { data } = await api.get(`/schedules/doctor/${selectedDoctorId}`);
        const list = data?.data?.schedules || data?.schedules || data?.data || data || [];
        setHasSchedules(Array.isArray(list) && list.length > 0);
      } catch (err) {
        // If error, assume no schedules
        setHasSchedules(false);
      } finally {
        setCheckingSchedules(false);
      }
    };
    
    checkSchedules();
  }, [selectedDoctorId, initial]);

  useEffect(() => {
    const loadPatients = async () => {
      if (!documentId || documentId.trim().length < 3) {
        setPatientResults([]);
        return;
      }
      setIsSearching(true);
      try {
        const { data } = await api.get(`/patients/search`, {
          params: { documentId: documentId.trim() },
        });
        const list = data?.data?.patients || data?.patients || [];
        setPatientResults(Array.isArray(list) ? list : []);
      } catch (err) {
        setPatientResults([]);
      } finally {
        setIsSearching(false);
      }
    };

    const t = setTimeout(loadPatients, 300);
    return () => clearTimeout(t);
  }, [documentId]);

  // Reserve slots when 10-minute slot changes (only for new appointments). Backend replaces caller's previous reservation for same doctor/date.
  useEffect(() => {
    if (initial?._id || !selectedDoctorId || !start || !hasSchedules) return; // Don't reserve when editing existing appointment, or if no doctor/time/schedules
    
    // Only reserve if time is in the future
    if (start <= new Date()) return;
    
    // 10-minute slot key: only call reserve when user moves to a different slot (avoids a call on every digit change)
    const slotKey = Math.floor(start.getTime() / 600000) * 600000; // 10 min = 600000 ms
    if (reservingRef.current || lastReservedSlotKeyRef.current === slotKey) {
      return;
    }
    
    const startTimeISO = start.toISOString();
    const reserveSlots = async () => {
      // Prevent duplicate calls
      if (reservingRef.current) {
        return;
      }
      
      reservingRef.current = true;
      lastReservationTimeRef.current = startTimeISO;
      setReservingSlots(true);
      
      try {
        // Ensure doctorId is a string
        const doctorIdValue = typeof selectedDoctorId === 'string' 
          ? selectedDoctorId 
          : (selectedDoctorId?._id || selectedDoctorId?.id);
        
        if (!doctorIdValue || typeof doctorIdValue !== 'string') {
          console.error("[SecretaryAppointmentForm] Invalid doctorId:", selectedDoctorId);
          showToast("Error: ID de doctor inválido", "error");
          return;
        }
        
        // Ensure startTime is a valid Date and convert to ISO string
        if (!(start instanceof Date) || isNaN(start.getTime())) {
          console.error("[SecretaryAppointmentForm] Invalid start time:", start);
          showToast("Error: Fecha de inicio inválida", "error");
          return;
        }
        
        const payload = {
          doctorId: doctorIdValue,
          startTime: startTimeISO,
        };
        
        // Only add clinicId if it's a valid non-empty string
        if (selectedClinicId && typeof selectedClinicId === 'string' && selectedClinicId.trim()) {
          payload.clinicId = selectedClinicId.trim();
        }
        
        
        // Clear any existing reservation before making a new one
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        
        const { data } = await api.post("/appointments/reserve-slots", payload);
        const reservation = data?.data?.reservation || data?.reservation;
        
        
        if (reservation?.reservationGroupId) {
          lastReservedSlotKeyRef.current = slotKey;
          setReservationGroupId(reservation.reservationGroupId);
          setReservationExpiresAt(parseUTC(reservation.expiresAt));
          setTimeRemaining(Math.max(0, Math.floor((parseUTC(reservation.expiresAt) - Date.now()) / 1000)));
          const reservedMins = reservation.reservedMinutes ?? (reservation.slotsReserved != null ? reservation.slotsReserved * 10 : 60);
          setMaxReservedMinutes(Math.max(5, Math.min(120, reservedMins)));
        } else {
          console.warn("[SecretaryAppointmentForm] Reservation response missing reservationGroupId:", reservation);
        }
      } catch (err) {
        const errorMsg = getUserFacingErrorMessage(err, "Error al reservar el horario.");
        const errorStatus = err?.response?.status;
        const errorData = err?.response?.data;
        
        console.error("[SecretaryAppointmentForm] Reservation error:", {
          status: errorStatus,
          message: errorMsg,
          data: errorData,
          payload: { doctorId: typeof selectedDoctorId === 'string' ? selectedDoctorId : (selectedDoctorId?._id || selectedDoctorId?.id), startTime: startTimeISO, clinicId: selectedClinicId }
        });
        
        // Slot not available: another appointment or final reservation is there — show warning and do not retry this slot
        const errorLower = (typeof errorMsg === 'string' ? errorMsg : '').toLowerCase();
        const isSlotNotAvailable = errorLower.includes("start slot is not available") || errorLower.includes("requested start slot is not available") || errorLower.includes("slot is not available");
        if (isSlotNotAvailable) {
          showToast("Este horario no está disponible. Ya hay otra cita o reserva.", "warning");
          lastReservedSlotKeyRef.current = slotKey; // Do not request reserve again for this slot
        } else if (errorLower.includes("schedule") || errorLower.includes("horario") || 
            errorLower.includes("working hours") || errorLower.includes("horarios de trabajo")) {
          setHasSchedules(false);
          showToast("No hay horarios configurados para este doctor. Por favor, configura los horarios de trabajo primero.", "error");
          lastReservedSlotKeyRef.current = null;
        } else {
          showToast(errorMsg, "error");
          lastReservedSlotKeyRef.current = null;
        }
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        setMaxReservedMinutes(60);
        lastReservationTimeRef.current = null;
      } finally {
        setReservingSlots(false);
        reservingRef.current = false;
      }
    };
    
    // Debounce reservation call (higher delay for date/time picker changes that cross many 10-min slots)
    const RESERVE_DEBOUNCE_MS = 800;
    const timer = setTimeout(reserveSlots, RESERVE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      // Don't reset reservingRef here as the async function handles it
    };
  }, [start, selectedDoctorId, selectedClinicId, initial, hasSchedules, showToast]);

  // Countdown timer for reservation
  useEffect(() => {
    if (!reservationExpiresAt) return;
    
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((reservationExpiresAt - Date.now()) / 1000));
      setTimeRemaining(remaining);
      
      if (remaining === 0) {
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        setMaxReservedMinutes(60);
        lastReservedSlotKeyRef.current = null; // Allow reserve again for same or other slot
        showToast("La reserva ha expirado. Por favor, selecciona un nuevo horario.", "error");
      }
    }, 1000);
    
    return () => clearInterval(interval);
  }, [reservationExpiresAt, showToast]);

  const save = async () => {
    if (!selectedDoctorId) {
      showToast("Seleccione un doctor.", "error");
      return;
    }
    if (!appointmentTypeId) {
      showToast("Seleccione el tipo de cita.", "error");
      return;
    }
    if (!start) {
      showToast("Seleccione fecha y hora.", "error");
      return;
    }
    if (isPastDate) {
      showToast("La fecha y hora no pueden ser en el pasado.", "error");
      return;
    }
    if (!patientId) {
      if (!documentId.trim() || !guestName.trim()) {
        showToast("Ingrese documento y nombre del paciente.", "error");
        return;
      }
      if (!guestEmail.trim() || !guestPhone.trim()) {
        showToast("Complete el email y teléfono del paciente.", "error");
        return;
      }
      if (!isValidEmail(guestEmail)) {
        showToast(EMAIL_INVALID_MESSAGE, "error");
        return;
      }
      if (guestPhone.replace(/\D/g, "").length < 7) {
        showToast("El teléfono debe tener al menos 7 dígitos.", "error");
        return;
      }
    }
    if (requireOverride && !overridePwd.trim()) {
      showToast(
        "Esta cita está fuera del horario laboral. Ingrese la clave del doctor para continuar.",
        "error"
      );
      return;
    }
    setSaving(true);
    try {
      if (initial?._id) {
        const doctorIdValue = typeof selectedDoctorId === 'string' 
          ? selectedDoctorId 
          : (selectedDoctorId?._id || selectedDoctorId?.id || null);
        const startISO = start.toISOString();
        const endISO = addMinutes(start, Number(duration)).toISOString();
        dispatch(patchAppointmentLocally({ id: initial._id, start: startISO, end: endISO }));
        const updated = await dispatch(
          updateAppt({
            id: initial._id,
            start: startISO,
            end: endISO,
            reason: reason || undefined,
            doctorId: doctorIdValue || undefined,
            clinicId: selectedClinicId && selectedClinicId.trim() ? selectedClinicId : undefined,
            overridePassword: requireOverride ? overridePwd : undefined,
          })
        ).unwrap();
        if (updated?.status === "pending") {
          showToast(
            "Cita actualizada. El paciente fue notificado y debe aprobar el cambio.",
            "info"
          );
        }
      } else {
        const doctorIdValue = typeof selectedDoctorId === 'string' 
          ? selectedDoctorId 
          : (selectedDoctorId?._id || selectedDoctorId?.id || null);
        
        if (!doctorIdValue) {
          showToast("Error: No se pudo identificar el doctor.", "error");
          setSaving(false);
          return;
        }
        
        // Check if reservation is still valid (only for new appointments)
        if (!reservationGroupId) {
          showToast("La reserva ha expirado. Por favor, espera a que se complete la nueva reserva.", "error");
          setSaving(false);
          return;
        }
        
        const payload = {
          doctorId: doctorIdValue,
          appointmentTypeId,
          start: start.toISOString(),
          end: addMinutes(start, Number(duration)).toISOString(),
          reservationGroupId, // Include reservation group ID
        };
        
        if (patientId) {
          payload.patientId = patientId;
        } else {
          payload.guestPatient = {
            fullName: guestName,
            email: guestEmail,
            phone: guestPhone,
            documentId: documentId.trim(),
          };
        }
        
        // Always send the modality (types allowing both require it). Video → no
        // clinic; in-person → attach the chosen consultorio if any.
        payload.modality = modality;
        if (!isVideo && selectedClinicId && selectedClinicId.trim()) {
          payload.clinicId = selectedClinicId;
        }

        if (reason && reason.trim()) {
          payload.reason = reason.trim();
        }

        if (requireOverride && overridePwd) {
          payload.overridePassword = overridePwd;
        }
        
        
        await dispatch(createAppt(payload)).unwrap();
        // Clear reservation immediately so remaining reserved slots are freed in the UI
        setReservationGroupId(null);
        setReservationExpiresAt(null);
        // Refetch before closing so the new appointment is in the calendar and draggable/resizable right away
        const saved = onSaved?.();
        if (saved && typeof saved.then === "function") await saved;
      }
      onClose({ skipUnsavedCheck: true });
    } catch (err) {
      // dispatch(...).unwrap() throws the rejectWithValue payload directly (a string) on thunk failure,
      // not an axios error — so check for that shape before falling back to raw-error extraction.
      const errorMessage = typeof err === "string"
        ? err
        : getUserFacingErrorMessage(err, "No se pudo guardar la cita. Verifique y vuelva a intentar.");
      showToast(errorMessage, "error");
      if (initial?._id) {
        const saved = onSaved?.();
        if (saved && typeof saved.then === "function") await saved;
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initial?._id) return;
    setDeleting(true);
    try {
      await dispatch(deleteAppt({ id: initial._id, cancellationReason: cancelReason.trim() })).unwrap();
      const saved = onSaved?.();
      if (saved && typeof saved.then === "function") await saved;
      onClose({ skipUnsavedCheck: true });
    } catch (err) {
      const errorMessage = typeof err === "string"
        ? err
        : getUserFacingErrorMessage(err, "No se pudo cancelar la cita. Intente nuevamente.");
      showToast(errorMessage, "error");
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
        <div>
      <h2 className="mb-3 text-xl font-semibold" style={{ color: "#1C1C1E" }}>
        {initial?._id ? "Editar cita" : "Nueva cita"}
      </h2>

      {!initial?._id && !hasSchedules && !checkingSchedules && selectedDoctorId && (
        <div className="mb-4 rounded-2xl bg-amber-50/90 p-4 shadow-md border" style={{ borderColor: "#F59E0B" }}>
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <div className="font-semibold text-sm mb-1" style={{ color: "#92400E" }}>
                ⚠️ Horarios no configurados
              </div>
              <div className="text-sm" style={{ color: "#78350F" }}>
                Este doctor no tiene horarios de trabajo configurados. Por favor, configura los horarios en la página de perfil antes de crear citas.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Doctor Selection */}
      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <div
          className="mb-3 text-sm font-semibold"
          style={{ color: "#1C1C1E" }}
        >
          Doctor
        </div>
        <select
          className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
          style={{ color: "#1C1C1E" }}
          value={selectedDoctorId}
          onChange={(e) => {
            setSelectedDoctorId(e.target.value);
            setAppointmentTypeId(""); // Reset appointment type when doctor changes
            setSelectedClinicId(""); // Reset clinic when doctor changes
          }}
          disabled={!!initial} // Can't change doctor when editing
        >
          <option value="">Seleccione un doctor</option>
          {secretaryDoctors.map((doc) => (
            <option key={doc._id} value={doc._id}>
              {doc.fullName || doc.name || doc._id}
            </option>
          ))}
        </select>
      </div>

      {/* Patient Data - Same as doctor form */}
      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <div
          className="mb-3 text-sm font-semibold"
          style={{ color: "#1C1C1E" }}
        >
          Datos del paciente
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Documento del paciente
            </label>
            <div className="relative">
              <input
                className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
                style={{ color: "#1C1C1E" }}
                value={documentId}
                onChange={(e) => {
                  setDocumentId(e.target.value);
                  setShowPatientDropdown(true);
                  setPatientId("");
                  setPatientName("");
                  setPatientEmail("");
                  setPatientPhone("");
                }}
                onFocus={() => setShowPatientDropdown(true)}
              />
              {showPatientDropdown && (
                <div className="absolute z-20 mt-2 w-full rounded-xl bg-white shadow-lg">
                  {isSearching && (
                    <div
                      className="px-3 py-2 text-sm"
                      style={{ color: "#555" }}
                    >
                      Buscando...
                    </div>
                  )}
                  {!isSearching &&
                    patientResults.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => {
                          setPatientId(p._id);
                          setDocumentId(p.documentId || documentId);
                          setPatientName(p.fullName || "");
                          setPatientEmail(p.email || "");
                          setPatientPhone(p.phone || "");
                          setShowPatientDropdown(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50"
                        style={{ color: "#1C1C1E" }}
                      >
                        {p.documentId} - {p.fullName}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Nombre del paciente
            </label>
            <input
              className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={patientId ? patientName : guestName}
              readOnly={!!patientId}
              onChange={(e) => setGuestName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Email del paciente
            </label>
            <input
              type="email"
              className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={patientId ? patientEmail : guestEmail}
              readOnly={!!patientId}
              onChange={(e) => setGuestEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Teléfono del paciente
            </label>
            <input
              type="tel"
              className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={patientId ? patientPhone : guestPhone}
              readOnly={!!patientId}
              onChange={(e) => setGuestPhone(e.target.value)}
            />
          </div>
        </div>

        {!patientId &&
          documentId.trim().length >= 3 &&
          patientResults.length === 0 && (
            <div
              className="mt-3 rounded-xl bg-amber-50/90 px-3 py-2 text-sm shadow-sm"
              style={{ color: "#92400e" }}
            >
              No encontramos un paciente registrado con este documento. Puedes
              crear esta cita como paciente invitado completando los datos.
            </div>
          )}
      </div>

      {/* Appointment Details */}
      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <div
          className="mb-3 text-sm font-semibold"
          style={{ color: "#1C1C1E" }}
        >
          Detalle de la cita
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Tipo de cita
            </label>
            <select
              className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
              value={appointmentTypeId}
              onChange={(e) => setAppointmentTypeId(e.target.value)}
              disabled={!selectedDoctorId}
            >
              <option value="">Seleccione un tipo</option>
              {selectedDoctorTypes.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
            Duración (minutos)
          </label>
          <select
              className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
              style={{ color: "#1C1C1E" }}
            value={Math.min(duration, maxDuration)}
            onChange={(e) => setDuration(Number(e.target.value))}
          >
            {durationOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm" style={{ color: "#555" }}>
              Fecha y hora
            </label>
            <input
              type="datetime-local"
              className={`w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md ${isPastDate ? "border-2 border-amber-500" : ""}`}
              style={{ color: "#1C1C1E", ...(isPastDate ? { borderColor: "#F59E0B" } : {}) }}
              value={start ? format(start, "yyyy-MM-dd'T'HH:mm") : ""}
              onChange={(e) => {
                const v = e.target.value;
                setStart(v ? new Date(v) : null);
              }}
              step={300}
            />
            {isPastDate && (
              <p className="mt-1 text-sm" style={{ color: "#B45309" }}>
                La fecha y hora no pueden ser en el pasado.
              </p>
            )}
          {reservationExpiresAt && !initial?._id && start && (
            <div className="mt-2 rounded-xl bg-blue-50/90 px-3 py-2 text-sm shadow-sm" style={{ color: "#1e40af" }}>
              {reservingSlots ? (
                "Reservando horario..."
              ) : (
                `Horario reservado. Tiempo restante: ${Math.floor(timeRemaining / 60)}:${(timeRemaining % 60).toString().padStart(2, '0')}`
              )}
            </div>
          )}
          </div>
          {/* Modality toggle (new appointments only): in-person vs video call. */}
          {!initial?._id && (
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm" style={{ color: "#555" }}>
                Modalidad
              </label>
              <div className="flex gap-2">
                {[
                  { key: "in_person", label: "En consultorio" },
                  { key: "video_call", label: "Videollamada" },
                ].map((opt) => {
                  const active = modality === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setModality(opt.key)}
                      className="flex-1 rounded-xl px-3 py-2 text-sm font-medium shadow-sm transition-shadow focus:outline-none"
                      style={{
                        backgroundColor: active ? "rgba(112,193,227,0.35)" : "#fff",
                        color: active ? "#1C1C1E" : "#555",
                        border: active
                          ? "1px solid rgba(112,193,227,0.8)"
                          : "1px solid #E5E7EB",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {isVideo && (
                <p className="mt-1 text-xs" style={{ color: "#555" }}>
                  Se generará una sala de video para que el paciente y el médico se unan.
                </p>
              )}
            </div>
          )}
          {!isVideo && selectedDoctorClinics.length > 0 && (
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm" style={{ color: "#555" }}>
                Clínica (opcional)
              </label>
              <select
                className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
                style={{ color: "#1C1C1E" }}
                value={selectedClinicId}
                onChange={(e) => setSelectedClinicId(e.target.value)}
                disabled={!selectedDoctorId}
              >
                <option value="">Sin clínica específica</option>
                {selectedDoctorClinics.map((clinic) => (
                  <option key={clinic._id} value={clinic._id}>
                    {clinic.name || clinic._id}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Reason */}
      <div className="mb-4 rounded-2xl bg-white/90 p-4 shadow-md">
        <label className="mb-1 block text-sm" style={{ color: "#555" }}>
          Motivo (opcional)
        </label>
        <input
          className="w-full rounded-xl bg-white px-3 py-2 outline-none shadow-sm transition-shadow focus:shadow-md"
          style={{ color: "#1C1C1E" }}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo de la cita"
        />
      </div>

      {/* Override Password */}
      {requireOverride && (
        <div className="mb-4 rounded-2xl bg-rose-50/90 p-4 shadow-md">
          <div
            className="mb-1 text-sm font-medium"
            style={{ color: "#991b1b" }}
          >
            Fuera del horario laboral
          </div>
          <input
            type="password"
            className="w-full rounded-xl bg-white px-3 py-2 shadow-sm outline-none transition-shadow focus:shadow-md"
            style={{ color: "#1C1C1E" }}
            placeholder="Clave del doctor (requerida)"
            value={overridePwd}
            onChange={(e) => setOverridePwd(e.target.value)}
          />
          <p className="mt-1 text-xs" style={{ color: "#991b1b" }}>
            * La clave será verificada por el servidor.
          </p>
        </div>
      )}

      {/* Delete Confirmation */}
      {showDeleteConfirm && (
        <div className="mb-4 rounded-2xl bg-rose-50/90 p-4 shadow-md">
          <div
            className="mb-2 text-sm font-medium"
            style={{ color: "#991b1b" }}
          >
            ¿Está seguro de eliminar esta cita?
          </div>
          <p className="mb-3 text-xs" style={{ color: "#991b1b" }}>
            La cita será eliminada y no aparecerá en el calendario.
          </p>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Motivo de la eliminación (obligatorio)"
            rows={2}
            maxLength={300}
            className="mb-3 w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-rose-200"
            style={{ borderColor: "#FCA5A5", color: "#1C1C1E" }}
          />
          {!cancelReason.trim() && (
            <p className="mb-3 text-xs" style={{ color: "#991b1b" }}>
              Escribe el motivo para poder eliminar la cita.
            </p>
          )}
          <div className="flex gap-2">
        <button
              type="button"
              onClick={() => setShowDeleteConfirm(false)}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              style={{ color: "#1C1C1E" }}
            >
              No eliminar
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || !cancelReason.trim()}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              style={{ color: "#991b1b" }}
            >
              {deleting ? "Eliminando…" : "Eliminar cita"}
            </button>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {initial?._id && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={saving || deleting}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
              style={{ color: "#991b1b" }}
            >
              Eliminar cita
            </button>
          )}
          {initial?._id && initial?.isOnline && (
            <VideoCallButton appointment={initial} size="md" />
          )}
        </div>
        <div className="flex gap-2 ml-auto">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || deleting}
            className="rounded-xl bg-white px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60"
            style={{ color: "#1C1C1E" }}
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={saving || deleting}
          onClick={save}
            className="rounded-xl px-4 py-2 text-sm font-medium shadow-md transition-shadow hover:shadow-lg disabled:opacity-60"
            style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
        >
          {saving ? "Guardando…" : "Guardar"}
        </button>
      </div>
      </div>
      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}

const EN_WEEKDAY = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const parseHHMM = (hhmm) => {
  const [h, m] = String(hhmm || "00:00")
    .split(":")
    .map((n) => parseInt(n, 10));
  return { h: isNaN(h) ? 0 : h, m: isNaN(m) ? 0 : m };
};

// Build per-location windows for a given date
function windowsByLocationForDate(date, availability) {
  const dayName = EN_WEEKDAY[date.getDay()];
  const blocks = (availability || []).filter(
    (b) => String(b.day || "").toLowerCase() === dayName.toLowerCase()
  );
  if (!blocks.length) return {};

  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();

  const map = {};
  for (const b of blocks) {
    const slots = Array.isArray(b.timeSlots) ? b.timeSlots : [];
    for (const s of slots) {
      const loc = String(s.location || "").trim();
      if (!loc) continue;
      const { h: fh, m: fm } = parseHHMM(s.from);
      const { h: th, m: tm } = parseHHMM(s.to);
      const start = new Date(y, m, d, fh, fm, 0, 0);
      const end = new Date(y, m, d, th, tm, 0, 0);
      if (end <= start) continue;
      if (!map[loc]) map[loc] = [];
      map[loc].push({ start, end });
    }
  }
  return map;
}

const insideAny = (date, windows) =>
  (windows || []).some((w) => date >= w.start && date < w.end);

// palette for location tints (ALL view)
const LOCATION_TINTS = [
  "rgba(99,102,241,0.12)", // indigo-ish
  "rgba(16,185,129,0.12)", // emerald-ish
  "rgba(245,158,11,0.12)", // amber-ish
  "rgba(59,130,246,0.12)", // blue-ish
  "rgba(236,72,153,0.12)", // pink-ish
  "rgba(139,92,246,0.12)", // violet-ish
];

// palette for clinic colors (appointment events)
const CLINIC_COLORS = [
  { bg: "rgba(99,102,241,0.9)", border: "rgba(99,102,241,1)", text: "#ffffff" }, // indigo
  { bg: "rgba(16,185,129,0.9)", border: "rgba(16,185,129,1)", text: "#ffffff" }, // emerald
  { bg: "rgba(245,158,11,0.9)", border: "rgba(245,158,11,1)", text: "#ffffff" }, // amber
  { bg: "rgba(59,130,246,0.9)", border: "rgba(59,130,246,1)", text: "#ffffff" }, // blue
  { bg: "rgba(236,72,153,0.9)", border: "rgba(236,72,153,1)", text: "#ffffff" }, // pink
  { bg: "rgba(139,92,246,0.9)", border: "rgba(139,92,246,1)", text: "#ffffff" }, // violet
  { bg: "rgba(34,197,94,0.9)", border: "rgba(34,197,94,1)", text: "#ffffff" }, // green
  { bg: "rgba(249,115,22,0.9)", border: "rgba(249,115,22,1)", text: "#ffffff" }, // orange
  { bg: "rgba(168,85,247,0.9)", border: "rgba(168,85,247,1)", text: "#ffffff" }, // purple
  { bg: "rgba(14,165,233,0.9)", border: "rgba(14,165,233,1)", text: "#ffffff" }, // sky
];

export default function DoctorCalendar({ className = "" }) {
  const dispatch = useDispatch();
  const { toast, showToast, hideToast } = useToast();
  const [pendingAction, setPendingAction] = useState(null);

  const authUser = useSelector((s) => s.auth.user);
  const userType =
    useSelector((s) => s.auth.userType) ||
    useSelector((s) => s.auth.user?.type);
  const authDoctorId = useSelector((s) => s.auth.user?._id);
  const doctor = useSelector((s) => s.doctor.me);
  const doctorLocations = useSelector((s) => s.doctor.locations);
  const clinics = useSelector((s) => s.doctor.clinics);
  const appts = useSelector((s) => s.appointments.items);
  const apptsLoading = useSelector((s) => s.appointments.loading);
  const language = useSelector((s) => s.language?.language) || "es";
  const dateFnsLocale = language === "en" ? dateFnsEnLocale : dateFnsEsLocale;
  const { t } = useTranslation();
  const d = t.dashboard || {};

  const isSecretary = userType === "secretary";

  const [date, setDate] = useState(new Date());
  const [view, setView] = useState("week"); // 'day' | 'week' | 'month'
  const [modal, setModal] = useState(null);
  const [formHasData, setFormHasData] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  useEffect(() => {
    if (modal) setFormHasData(false);
  }, [modal]);

  const handleCloseModal = (opts) => {
    if (opts?.skipUnsavedCheck) {
      setModal(null);
      setShowCloseConfirm(false);
      setFormHasData(false);
    } else {
      if (formHasData) setShowCloseConfirm(true);
      else setModal(null);
    }
  };

  const [selectedLoc, setSelectedLoc] = useState("ALL");
  const [selectedClinic, setSelectedClinic] = useState("ALL");
  const [selectedDoctor, setSelectedDoctor] = useState("ALL");
  const [showCancelledOnly, setShowCancelledOnly] = useState(false);
  const [doctorId, setDoctorId] = useState(null);
  const [appointmentTypes, setAppointmentTypes] = useState([]);
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [vacations, setVacations] = useState([]);
  const [schedules, setSchedules] = useState([]); // Working hours for calendar grey blocks
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [scheduledVideoCalls, setScheduledVideoCalls] = useState([]);
  const [videoCallsRefreshTrigger, setVideoCallsRefreshTrigger] = useState(0);
  const calendarRef = useRef(null);
  const hasInitializedDoctorSelection = useRef(false);
  const videoCallsFetchRef = useRef("");

  const doctorLoadedRef = useRef(false);
  const doctorsFetchingRef = useRef(false);
  useEffect(() => {
    // Wait for userType to be determined
    if (!userType) return;
    
    if (doctorLoadedRef.current) return;
    
    // Explicitly check for secretary - never call doctor endpoints for secretaries
    if (userType === "secretary") {
      if (doctorsFetchingRef.current) return;
      doctorsFetchingRef.current = true;
      // Fetch doctors for secretary
      api
        .get("/secretaries/me/doctors")
        .then(({ data }) => {
          const doctors =
            data?.data?.doctors || data?.doctors || data?.data || data || [];
          setSecretaryDoctors(Array.isArray(doctors) ? doctors : []);
          doctorLoadedRef.current = true;
        })
        .catch(() => {
          setSecretaryDoctors([]);
          doctorLoadedRef.current = true;
        })
        .finally(() => {
          doctorsFetchingRef.current = false;
        });
    } else if (userType === "doctor") {
      // Only fetch doctor data if explicitly a doctor
      doctorLoadedRef.current = true;
    dispatch(fetchDoctorMe());
      dispatch(fetchClinics());
    }
  }, [dispatch, isSecretary, userType]);

  const typesLoadedRef = useRef(false);
  const typesFetchingRef = useRef(false);
  const lastTypesDoctorRef = useRef(null);
  useEffect(() => {
    // Wait for userType to be determined
    if (!userType) return;
    
    // Explicitly check for secretary
    if (userType === "secretary") {
      // For secretaries, fetch appointment types from the selected doctor or first doctor
      const targetDoctorId = selectedDoctor !== "ALL" ? selectedDoctor : (secretaryDoctors.length > 0 ? secretaryDoctors[0]._id : null);
      
      // Skip if no doctor selected or if we already loaded types for this doctor
      if (!targetDoctorId || (lastTypesDoctorRef.current === targetDoctorId && typesLoadedRef.current)) {
        return;
      }
      
      // Prevent duplicate calls
      if (typesFetchingRef.current) return;
      typesFetchingRef.current = true;
      lastTypesDoctorRef.current = targetDoctorId;
      
      api.get(`/appointment-types/doctor/${targetDoctorId}`)
        .then(({ data }) => {
          const list =
            data?.data?.appointmentTypes ||
            data?.appointmentTypes ||
            data?.data ||
            data ||
            [];
          setAppointmentTypes(Array.isArray(list) ? list : []);
          typesLoadedRef.current = true;
        })
        .catch(() => {
          setAppointmentTypes([]);
          typesLoadedRef.current = true;
        })
        .finally(() => {
          typesFetchingRef.current = false;
        });
    } else if (userType === "doctor") {
      // For doctors, only load once
      if (typesLoadedRef.current) return;
      if (typesFetchingRef.current) return;
      typesFetchingRef.current = true;
      typesLoadedRef.current = true;
      
      api.get("/appointment-types/me")
        .then(({ data }) => {
          const list =
            data?.data?.appointmentTypes ||
            data?.appointmentTypes ||
            data?.data ||
            data ||
            [];
          setAppointmentTypes(Array.isArray(list) ? list : []);
        })
        .catch(() => {
          setAppointmentTypes([]);
        })
        .finally(() => {
          typesFetchingRef.current = false;
        });
    }
  }, [isSecretary, selectedDoctor, secretaryDoctors, userType]);

  // Fetch vacations for doctors
  const vacationsLoadedRef = useRef(false);
  const vacationsFetchingRef = useRef(false);
  useEffect(() => {
    // Wait for userType to be determined
    if (!userType) return;
    
    // Secretaries don't have vacations
    if (userType === "secretary") {
      setVacations([]);
      return;
    }
    
    // Only fetch for doctors
    if (userType !== "doctor") return;
    if (vacationsLoadedRef.current || vacationsFetchingRef.current) return;
    vacationsFetchingRef.current = true;
    const loadVacations = async () => {
      try {
        const { data } = await api.get("/vacations/me");
        const list = data?.data?.vacations || data?.vacations || data?.data || data || [];
        const vacationsList = Array.isArray(list) ? list : [];
        setVacations(vacationsList);
        vacationsLoadedRef.current = true;
      } catch (err) {
        setVacations([]);
        vacationsLoadedRef.current = true;
      } finally {
        vacationsFetchingRef.current = false;
      }
    };
    loadVacations();
  }, [isSecretary, userType]);

  // Fetch working hours (schedules) for doctors - show as grey blocks in calendar
  const schedulesLoadedRef = useRef(false);
  const schedulesFetchingRef = useRef(false);
  useEffect(() => {
    if (!userType || userType !== "doctor") return;
    if (schedulesLoadedRef.current || schedulesFetchingRef.current) return;
    schedulesFetchingRef.current = true;
    api
      .get("/schedules/me")
      .then(({ data }) => {
        const list = data?.data?.schedules || data?.schedules || data?.data || data || [];
        setSchedules(Array.isArray(list) ? list : []);
        schedulesLoadedRef.current = true;
      })
      .catch(() => {
        setSchedules([]);
        schedulesLoadedRef.current = true;
      })
      .finally(() => {
        schedulesFetchingRef.current = false;
      });
  }, [userType]);

  useEffect(() => {
    if (isSecretary) {
      // For secretaries, use selected doctor or keep "ALL" if selected
      if (selectedDoctor === "ALL") {
        // When "ALL" is selected, set doctorId to null so we fetch for all doctors
        // NEVER override "ALL" once it's been set
        setDoctorId(null);
        hasInitializedDoctorSelection.current = true;
      } else if (selectedDoctor && selectedDoctor !== "ALL") {
        // A specific doctor is selected
        setDoctorId(selectedDoctor);
        hasInitializedDoctorSelection.current = true;
      } else if (!selectedDoctor && !hasInitializedDoctorSelection.current && secretaryDoctors.length > 0) {
        // Only auto-select first doctor on initial load if selectedDoctor is null/undefined
        // Don't override "ALL" selection once it's been set
        setDoctorId(secretaryDoctors[0]._id);
        setSelectedDoctor(secretaryDoctors[0]._id);
        hasInitializedDoctorSelection.current = true;
      } else {
        setDoctorId(null);
      }
    } else {
      // For doctors: use auth user id or doctor (me) id so calendar fetch always runs
      const id =
        authDoctorId ||
        authUser?._id ||
        authUser?.id ||
        doctor?._id ||
        doctor?.id ||
        null;
      setDoctorId(id);
    }
  }, [authDoctorId, authUser, doctor, isSecretary, selectedDoctor, secretaryDoctors]);

  const range = useMemo(() => {
    if (view === "day") {
      return {
        from: startOfDay(date).toISOString(),
        to: endOfDay(date).toISOString(),
      };
    }
    return {
      from: startOfWeek(date, { weekStartsOn: 1 }).toISOString(),
      to: endOfWeek(date, { weekStartsOn: 1 }).toISOString(),
    };
  }, [date, view]);

  // For secretaries: fetch ALL appointments once (no date filters) and store locally, then filter locally
  const allAppointmentsLoadedRef = useRef(false);
  const allAppointmentsFetchingRef = useRef(false);
  const lastFetchRef = useRef("");
  const fetchTimerRef = useRef(null);
  
  // Fetch ALL appointments for secretaries (only once, when doctors are loaded)
  useEffect(() => {
    if (!userType || !isSecretary) return;
    if (secretaryDoctors.length === 0) return; // Wait for doctors to be loaded
    if (allAppointmentsLoadedRef.current) return; // Already loaded
    if (allAppointmentsFetchingRef.current) return; // Already fetching
    
    allAppointmentsFetchingRef.current = true;
    
    // Fetch ALL appointments - no date filters, no doctorId filter
    dispatch(
      fetchAppointments({
        doctorId: undefined, // No doctorId = fetch ALL appointments for all linked doctors
        // No from/to dates - fetch everything
      })
    ).then(() => {
      allAppointmentsLoadedRef.current = true;
      allAppointmentsFetchingRef.current = false;
    }).catch(() => {
      allAppointmentsFetchingRef.current = false;
    });
  }, [isSecretary, userType, secretaryDoctors.length, dispatch]);
  
  // For doctors: fetch appointments normally (with date range filtering)
  useEffect(() => {
    if (!userType) return;
    if (isSecretary) return; // Secretaries use the all-appointments fetch above
    
    // For doctors, only fetch if we have a doctorId
    if (!doctorId) return;
    
    const clinicKey = selectedClinic !== "ALL" ? selectedClinic : "ALL";
    const key = `${doctorId}-${range.from}-${range.to}-${clinicKey}`;
    if (lastFetchRef.current === key) return;
    lastFetchRef.current = key;
    if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    fetchTimerRef.current = setTimeout(() => {
      dispatch(
        fetchAppointments({
          doctorId: undefined, // Doctors don't need doctorId in params
          ...range,
          clinicId: selectedClinic !== "ALL" ? selectedClinic : undefined,
        })
      );
    }, 500);
    return () => {
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, [doctorId, range, dispatch, selectedClinic, isSecretary, userType]);

  // Refetch scheduled video calls when user switches back to tab (e.g. after creating one)
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") setVideoCallsRefreshTrigger((t) => t + 1);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Fetch scheduled video calls in range (for calendar display)
  const effectiveDoctorId = doctorId || authDoctorId || authUser?._id || authUser?.id || doctor?._id || doctor?.id;
  useEffect(() => {
    if (!range?.from || !range?.to) return;
    const doctorIdForVideo = isSecretary ? (selectedDoctor !== "ALL" ? selectedDoctor : undefined) : effectiveDoctorId;
    if (!isSecretary && !effectiveDoctorId) return;
    const key = `${range.from}-${range.to}-${doctorIdForVideo || "all"}-${videoCallsRefreshTrigger}`;
    if (videoCallsFetchRef.current === key) return;
    videoCallsFetchRef.current = key;
    getScheduledVideoCallsInRange({
      from: range.from,
      to: range.to,
      doctorId: doctorIdForVideo || undefined,
    })
      .then((list) => setScheduledVideoCalls(Array.isArray(list) ? list : []))
      .catch(() => setScheduledVideoCalls([]));
  }, [range, isSecretary, selectedDoctor, effectiveDoctorId, videoCallsRefreshTrigger]);

  // stable color index for each clinic
  const clinicColorIndex = useMemo(() => {
    const map = {};
    const allClinics = clinics || [];
    allClinics.forEach((clinic, idx) => {
      if (clinic?._id) {
        map[clinic._id] = idx % CLINIC_COLORS.length;
      }
    });
    return map;
  }, [clinics]);

  // Clinic color map for CustomResourceCalendar - always computed
  const clinicColorMap = useMemo(() => {
    const map = {};
    if (isSecretary) {
      secretaryDoctors.forEach((doc) => {
        map[doc._id] = "#6366f1";
      });
    } else {
      clinics.forEach((clinic) => {
        const clinicId = clinic._id;
        const colorIndex =
          clinicColorIndex[clinicId] !== undefined
            ? clinicColorIndex[clinicId]
            : 0;
        const color = CLINIC_COLORS[colorIndex];
        map[clinicId] = color.bg;
      });
    }
    return map;
  }, [isSecretary, secretaryDoctors, clinics, clinicColorIndex]);

  // Resources: clinics for doctors, doctors for secretaries
  // When "ALL" is selected, show a single combined column
  // When a specific clinic/doctor is selected, show only that column
  const resources = useMemo(() => {
    if (isSecretary) {
      if (selectedDoctor !== "ALL") {
        // Show only selected doctor
        const doc = secretaryDoctors.find((d) => d._id === selectedDoctor);
        if (!doc) return [];
        return [
          {
            id: doc._id,
            title: doc.fullName || doc.name || doc._id,
            extendedProps: { type: "doctor", data: doc, color: "#6366f1" },
          },
        ];
      } else {
        // Show all doctors in a single combined column
        return [
          {
            id: "ALL_DOCTORS",
            title: "Todos los Doctores",
            extendedProps: {
              type: "doctor",
              data: null,
              color: "#6366f1",
              isCombined: true,
            },
          },
        ];
      }
    } else {
      // For doctors, show clinics as resources with colors
      // If no clinics, show a single "default" resource
      if (!clinics || clinics.length === 0) {
        return [
          {
            id: "default",
            title: doctor?.fullName || "Mi Calendario",
            extendedProps: { type: "clinic", data: null, color: "#6366f1" },
          },
        ];
      }
      if (selectedClinic !== "ALL") {
        // Show only selected clinic
        const clinic = clinics.find((c) => c._id === selectedClinic);
        if (!clinic) return [];
        const clinicId = clinic._id;
        const colorIndex =
          clinicColorIndex[clinicId] !== undefined
            ? clinicColorIndex[clinicId]
            : 0;
        const color = CLINIC_COLORS[colorIndex];
        return [
          {
            id: clinic._id,
            title: clinic.name || clinic._id,
            extendedProps: { type: "clinic", data: clinic, color: color.bg },
          },
        ];
      } else {
        // Show all clinics in a single combined column
        return [
          {
            id: "ALL_CLINICS",
            title: "Todas las Clínicas",
            extendedProps: {
              type: "clinic",
              data: null,
              color: "#6366f1",
              isCombined: true,
            },
          },
        ];
      }
    }
  }, [
    isSecretary,
    secretaryDoctors,
    clinics,
    doctor,
    clinicColorIndex,
    selectedClinic,
    selectedDoctor,
  ]);

  const isAppointmentCancelled = useCallback((appt) => {
    const status = appt?.status;
    return status != null && String(status).toLowerCase().includes("cancelled");
  }, []);

  // For secretaries: filter appointments locally based on selectedDoctor and date range
  // For doctors: use appointments as-is (already filtered by backend)
  // By default hide cancelled; toggle showCancelledOnly to show only cancelled.
  const filteredAppts = useMemo(() => {
    let list;
    if (!isSecretary) {
      // For doctors, filter by date range only (backend already filtered by clinic)
      list = appts.filter((appt) => {
        const apptStart = parseUTC(appt.start || appt.startTime || appt.dateTime);
        const rangeStart = parseUTC(range.from);
        const rangeEnd = parseUTC(range.to);
        return apptStart >= rangeStart && apptStart <= rangeEnd;
      });
    } else {
      // For secretaries: filter by selectedDoctor and date range locally
      list = appts.filter((appt) => {
        const apptStart = parseUTC(appt.start || appt.startTime || appt.dateTime);
        const rangeStart = parseUTC(range.from);
        const rangeEnd = parseUTC(range.to);
        if (apptStart < rangeStart || apptStart > rangeEnd) return false;
        if (selectedDoctor !== "ALL") {
          const apptDoctorId = appt.doctor?._id || appt.doctorId;
          if (apptDoctorId !== selectedDoctor) return false;
        }
        return true;
      });
    }
    // Filter by cancelled: default show only active; when showCancelledOnly show only cancelled
    return list.filter((appt) => {
      const cancelled = isAppointmentCancelled(appt);
      return showCancelledOnly ? cancelled : !cancelled;
    });
  }, [appts, isSecretary, selectedDoctor, range, showCancelledOnly, isAppointmentCancelled]);

  // Other appointments on the same day as the one being edited (for duration cap / no overlap)
  const otherAppointmentsOnDayForModal = useMemo(() => {
    const appt = modal?.type === "edit" ? modal?.data?.appt : null;
    if (!appt) return [];
    const apptDoctorId = appt.doctor?._id || appt.doctorId;
    const apptStart = appt.start || appt.startTime || appt.dateTime;
    if (apptDoctorId == null || !apptStart) return [];
    const apptDayStart = startOfDay(parseUTC(apptStart)).getTime();
    return filteredAppts.filter((a) => {
      if ((a._id || a.id) === (appt._id || appt.id)) return false;
      if ((a.doctor?._id || a.doctorId) !== apptDoctorId) return false;
      return startOfDay(parseUTC(a.start || a.startTime || a.dateTime)).getTime() === apptDayStart;
    });
  }, [modal?.type, modal?.data?.appt, filteredAppts]);

  // Filter scheduled video calls by range and (for secretary) selected doctor
  const filteredVideoCalls = useMemo(() => {
    const rangeStart = parseUTC(range.from);
    const rangeEnd = parseUTC(range.to);
    return scheduledVideoCalls.filter((call) => {
      const start = parseUTC(call.scheduledStart);
      if (start < rangeStart || start > rangeEnd) return false;
      if (isSecretary && selectedDoctor !== "ALL") {
        const callDoctorId = call.doctor?._id || call.doctor;
        if (callDoctorId !== selectedDoctor) return false;
      }
      return true;
    });
  }, [scheduledVideoCalls, range, isSecretary, selectedDoctor]);

  // Map appointments to events with resourceId (depend on filteredAppts so events update when range changes)
  const events = useMemo(() => {
    const appointmentEvents = filteredAppts
      .map((appt) => {
        // Determine which resource this appointment belongs to
        let resourceId = null;
        let actualResourceId = null;

        if (isSecretary) {
          // For secretaries, use the appointment's doctorId
          actualResourceId = appt.doctor?._id || appt.doctorId;
          if (selectedDoctor !== "ALL") {
            // Filter by selected doctor (already filtered above, but keep for resourceId)
            resourceId = actualResourceId;
          } else {
            // All doctors - use combined resource
            resourceId = "ALL_DOCTORS";
          }
        } else {
          // For doctors, use the appointment's clinicId, or default
          actualResourceId = appt.clinic?._id || appt.clinicId || "default";
          if (selectedClinic !== "ALL") {
            // Filter by selected clinic
            if (actualResourceId !== selectedClinic) {
              return null;
            }
            resourceId = actualResourceId;
          } else {
            // When "ALL": use "ALL_CLINICS" only if we have clinics; otherwise the only resource is "default"
            resourceId = clinics && clinics.length > 0 ? "ALL_CLINICS" : "default";
          }
        }

        const event = toEvent(appt, resourceId);
        if (event) {
          // Store the actual resource ID for color coding when showing all
          event.extendedProps.actualResourceId = actualResourceId;
        }
        return event;
      })
      .filter(Boolean);

    // Video calls are now regular appointments (isOnline), so they're already
    // in appointmentEvents. The old standalone ScheduledVideoCall events are no
    // longer merged in — the model is being retired (see the migration script).
    return appointmentEvents;
  }, [filteredAppts, isSecretary, selectedClinic, selectedDoctor, clinics]);

  const availability = doctor?.profile?.availability || [];
  const hasAvailability =
    Array.isArray(availability) && availability.length > 0;

  // Build the set of locations from availability if not explicitly provided
  const availabilityLocations = useMemo(() => {
    const set = new Set();
    for (const b of availability) {
      for (const s of b?.timeSlots || []) {
        if (s?.location) set.add(String(s.location));
      }
    }
    return Array.from(set);
  }, [availability]);

  const allLocations = useMemo(() => {
    const fromProfile =
      doctorLocations && doctorLocations.length ? doctorLocations : [];
    const merged = new Set([...(fromProfile || []), ...availabilityLocations]);
    return Array.from(merged);
  }, [doctorLocations, availabilityLocations]);

  // stable color index for each location
  const locationColorIndex = useMemo(() => {
    const map = {};
    allLocations.forEach((loc, idx) => {
      map[loc] = idx % LOCATION_TINTS.length;
    });
    return map;
  }, [allLocations]);

  const slotPropGetter = useCallback(
    (slotDate) => {
      if (!hasAvailability) return {};
      const map = windowsByLocationForDate(slotDate, availability);

      if (selectedLoc !== "ALL") {
        const windows = map[selectedLoc] || [];
        const isWorking = insideAny(slotDate, windows);
        return isWorking
          ? {}
          : {
              style: {
                background:
                  "repeating-linear-gradient(45deg, rgba(244,63,94,0.10), rgba(244,63,94,0.10) 8px, rgba(244,63,94,0.14) 8px, rgba(244,63,94,0.14) 16px)",
              },
            };
      }

      // ALL view: pick the first location that contains this minute
      for (const loc of allLocations) {
        const windows = map[loc] || [];
        if (insideAny(slotDate, windows)) {
          const tint = LOCATION_TINTS[locationColorIndex[loc]];
          return { style: { background: tint } };
        }
      }

      // not available in ANY location => red blocked
      return {
        style: {
          background:
            "repeating-linear-gradient(45deg, rgba(244,63,94,0.10), rgba(244,63,94,0.10) 8px, rgba(244,63,94,0.14) 8px, rgba(244,63,94,0.14) 16px)",
        },
      };
    },
    [
      hasAvailability,
      availability,
      selectedLoc,
      allLocations,
      locationColorIndex,
    ]
  );

  const dayPropGetter = useCallback(
    (day) => {
      if (!hasAvailability) return {};
      const map = windowsByLocationForDate(day, availability);

      if (selectedLoc !== "ALL") {
        const hasAny = (map[selectedLoc] || []).length > 0;
        return hasAny ? {} : { style: { background: "rgba(244,63,94,0.10)" } };
      }

      // ALL: day is red only if NO location has windows that day
      const anyLocHas = allLocations.some((loc) => (map[loc] || []).length > 0);
      return anyLocHas ? {} : { style: { background: "rgba(244,63,94,0.10)" } };
    },
    [hasAvailability, availability, selectedLoc, allLocations]
  );

  const handleSlotClick = useCallback(
    ({ resourceId, start, end }) => {
      const snappedStart = new Date(
        Math.floor(start.getTime() / 300000) * 300000
      );
      const snappedEnd = new Date(Math.ceil(end.getTime() / 300000) * 300000);

      let requireOverride = false;

      if (hasAvailability) {
        const map = windowsByLocationForDate(snappedStart, availability);

        if (selectedLoc !== "ALL") {
          requireOverride = !insideAny(snappedStart, map[selectedLoc] || []);
        } else {
          // require override only if it's not available in ANY location
          const availableSomewhere = allLocations.some((loc) =>
            insideAny(snappedStart, map[loc] || [])
          );
          requireOverride = !availableSomewhere;
        }
      }

      if (requireOverride) {
        setPendingAction({
          type: "createAppointment",
          message: "Este horario no está disponible en la ubicación seleccionada (o en ninguna, si ve 'Todos'). ¿Desea crear la cita de todas formas? Se requerirá clave.",
          data: {
            start: snappedStart,
            end: snappedEnd,
            requireOverride,
            resourceId: resourceId,
          },
        });
        return;
      }

      setModal({
        type: "create",
        data: {
          start: snappedStart,
          end: snappedEnd,
          requireOverride,
          resourceId: resourceId,
        },
      });
    },
    [hasAvailability, availability, selectedLoc, allLocations]
  );

  const confirmIfOverlap = useCallback((candidate, evts, excludeId, onConfirmed) => {
    const conflict = findOverlap(candidate, evts, { excludeId });
    if (!conflict) {
      onConfirmed();
      return;
    }
    setPendingAction({
      type: "overlap",
      message: `La cita ${fmtRange(
        candidate.start,
        candidate.end
      )} se superpone con ${fmtRange(
        conflict.start,
        conflict.end
      )}. ¿Desea continuar?`,
      onConfirmed,
    });
  }, []);

  const doApplyMoveResize = useCallback(
    async (apptId, startISO, endISO) => {
      dispatch(patchAppointmentLocally({ id: apptId, start: startISO, end: endISO }));
      try {
        const updated = await dispatch(
          updateAppt({
            id: apptId,
            start: startISO,
            end: endISO,
            doctorId: doctorId,
          })
        ).unwrap();
        if (updated?.status === "pending") {
          showToast(
            language === "es"
              ? "Cita actualizada. El paciente fue notificado y debe aprobar el cambio."
              : "Appointment updated. The patient has been notified and must approve the change.",
            "info"
          );
        }
        api.clearCache?.(isSecretary ? "/secretaries/me/appointments" : "/doctors/me/appointments");
        const targetDoctorId = isSecretary
          ? (selectedDoctor !== "ALL" && selectedDoctor ? selectedDoctor : undefined)
          : undefined;
        await dispatch(
          fetchAppointments({
            doctorId: targetDoctorId,
            ...range,
            clinicId: selectedClinic !== "ALL" ? selectedClinic : undefined,
          })
        );
      } catch (err) {
        const errorMessage = typeof err === "string"
          ? err
          : getUserFacingErrorMessage(err, "No se pudo actualizar la cita. Verifique los permisos.");
        showToast(errorMessage, "error");
        const targetDoctorId = isSecretary
          ? (selectedDoctor !== "ALL" && selectedDoctor ? selectedDoctor : undefined)
          : undefined;
        dispatch(
          fetchAppointments({
            doctorId: targetDoctorId,
            ...range,
            clinicId: selectedClinic !== "ALL" ? selectedClinic : undefined,
          })
        );
      }
    },
    [range, doctorId, selectedClinic, isSecretary, selectedDoctor, dispatch, showToast, language]
  );

  const handleEventDrop = useCallback(
    ({ event, start, end }) => {
      if (event.extendedProps?.isScheduledVideoCall) return;
      const appt = event.extendedProps.resource;
      if (!appt?._id) return;
      const startISO = start.toISOString();
      const endISO = end.toISOString();
      const dateLabel = format(start, language === "es" ? "EEEE d 'de' MMM, HH:mm" : "EEEE, MMM d, HH:mm", { locale: dateFnsLocale });
      const timeRange = `${format(start, "HH:mm")}–${format(end, "HH:mm")}`;
      setPendingAction({
        type: "moveResize",
        title: language === "es" ? "Mover cita" : "Move appointment",
        message: language === "es"
          ? `¿Mover la cita al ${dateLabel} (${timeRange})?`
          : `Move this appointment to ${dateLabel} (${timeRange})?`,
        onConfirmed: () => doApplyMoveResize(appt._id, startISO, endISO),
      });
    },
    [language, dateFnsLocale, doApplyMoveResize]
  );

  const handleEventResize = useCallback(
    ({ event, start, end }) => {
      if (event.extendedProps?.isScheduledVideoCall) return;
      const appt = event.extendedProps.resource;
      if (!appt?._id) return;
      const startISO = start.toISOString();
      const endISO = end.toISOString();
      const dateLabel = format(start, language === "es" ? "EEEE d 'de' MMM, HH:mm" : "EEEE, MMM d, HH:mm", { locale: dateFnsLocale });
      const timeRange = `${format(start, "HH:mm")}–${format(end, "HH:mm")}`;
      setPendingAction({
        type: "moveResize",
        title: language === "es" ? "Cambiar horario de la cita" : "Change appointment time",
        message: language === "es"
          ? `¿Cambiar el horario de la cita al ${dateLabel} (${timeRange})?`
          : `Change this appointment to ${dateLabel} (${timeRange})?`,
        onConfirmed: () => doApplyMoveResize(appt._id, startISO, endISO),
      });
    },
    [language, dateFnsLocale, doApplyMoveResize]
  );

  const handleEventClick = useCallback((event) => {
    if (event.extendedProps?.isScheduledVideoCall) {
      showToast("video llamada programada. Ve a Video Llamadas para unirte o ver el historial.", "info");
      return;
    }
    const appt = event.extendedProps.resource;
    setModal({
      type: "edit",
      data: {
        appt,
        start: new Date(event.start),
        end: new Date(event.end),
        requireOverride: false,
      },
    });
  }, [showToast]);

  const todayEvents = useMemo(() => {
    return events
      .filter((e) => {
        const eventDate = new Date(e.start);
        return isToday(eventDate, date);
      })
      .sort((a, b) => new Date(a.start) - new Date(b.start))
      .map((e) => ({
        id: e.id,
        title: e.title,
        start: new Date(e.start),
        end: new Date(e.end),
        resource: e.extendedProps?.resource,
      }));
  }, [events, date]);

  const derivedLocationsFromEvents = useMemo(() => {
    const unique = Array.from(
      new Set(
        events
          .map((e) => e?.resource?.location)
          .filter(Boolean)
          .map((s) => String(s))
      )
    );
    return unique;
  }, [events]);

  const locationOptions = useMemo(() => {
    const base = allLocations.length
      ? allLocations
      : derivedLocationsFromEvents;
    return ["ALL", ...base];
  }, [allLocations, derivedLocationsFromEvents]);

  function Toolbar({ label, onNavigate, onView }) {
    return (
      <div className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-white/90 p-3 shadow-md">
        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              onClick={() => setShowDatePicker(!showDatePicker)}
              className="flex items-center justify-center rounded-lg bg-white p-2 shadow-sm transition-shadow hover:shadow-md"
              style={{ color: "#1C1C1E" }}
              title="Seleccionar fecha"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            </button>
            {showDatePicker && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/20"
                  onClick={() => setShowDatePicker(false)}
                />
                <div className="absolute left-0 top-full z-50 mt-2 animate-in fade-in slide-in-from-top-2 duration-200">
                  <MiniMonthCalendar
                    value={date}
                    onChange={(selectedDate) => {
                      setDate(selectedDate);
                      setShowDatePicker(false);
                    }}
                    locale={dateFnsLocale}
                  />
                </div>
              </>
            )}
          </div>
          <button
            onClick={() => onNavigate("TODAY")}
            className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium shadow-sm transition-shadow hover:shadow-md"
            style={{ color: "#1C1C1E" }}
          >
            Hoy
          </button>
          <div className="flex items-center">
            <button
              onClick={() => onNavigate("PREV")}
              className="rounded-l-lg bg-white px-3 py-1.5 shadow-sm transition-shadow hover:shadow-md"
              style={{ color: "#1C1C1E" }}
              aria-label="Anterior"
            >
              ‹
            </button>
            <button
              onClick={() => onNavigate("NEXT")}
              className="rounded-r-lg bg-white px-3 py-1.5 shadow-sm transition-shadow hover:shadow-md"
              style={{ color: "#1C1C1E" }}
              aria-label="Siguiente"
            >
              ›
            </button>
          </div>
          <div
            className="ml-3 text-lg font-semibold"
            style={{ color: "#1C1C1E" }}
          >
            {label}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Toggle: show cancelled appointments */}
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <span className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
              {d.showCancelledAppointments || "Ver canceladas"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={showCancelledOnly}
              onClick={() => setShowCancelledOnly((v) => !v)}
              className="relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#70C1E3] focus:ring-offset-2"
              style={{
                backgroundColor: showCancelledOnly ? "#991b1b" : "#E5E7EB",
              }}
            >
              <span
                className="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform"
                style={{
                  transform: showCancelledOnly ? "translateX(1.375rem)" : "translateX(0.125rem)",
                }}
              />
            </button>
          </label>

          {[
            { v: "day", label: "Día" },
            { v: "week", label: "Semana" },
            { v: "month", label: "Mes" },
          ].map((opt) => (
              <button
                key={opt.v}
              onClick={() => {
                onView(opt.v);
                setView(opt.v);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-shadow ${
                view === opt.v
                  ? "shadow-md"
                  : "bg-white shadow-sm hover:shadow-md"
              }`}
              style={{
                backgroundColor:
                  view === opt.v ? "#70C1E3" : "rgba(255, 255, 255, 0.9)",
                color: view === opt.v ? "#1C1C1E" : "#1C1C1E",
              }}
              >
                {opt.label}
              </button>
          ))}
        </div>
      </div>
    );
  }

  // Small legend for ALL view to explain colors
  function LocationLegend() {
    if (selectedLoc !== "ALL" || !allLocations.length) return null;
    return (
      <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg bg-white/60 px-3 py-2 text-xs shadow-sm">
        {allLocations.map((loc) => {
          const bg = LOCATION_TINTS[locationColorIndex[loc]];
          return (
            <span key={loc} className="inline-flex items-center gap-2">
              <span
                className="inline-block h-3 w-6 rounded"
                style={{ background: bg }}
              />
              <span style={{ color: "#555" }}>{loc}</span>
            </span>
          );
        })}
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-3 w-6 rounded"
            style={{
              background:
                "repeating-linear-gradient(45deg, rgba(244,63,94,0.10), rgba(244,63,94,0.10) 8px, rgba(244,63,94,0.14) 8px, rgba(244,63,94,0.14) 16px)",
            }}
          />
          <span style={{ color: "#555" }}>No disponible en ninguna</span>
        </span>
      </div>
    );
  }

  // Clinic color legend
  function ClinicLegend() {
    if (!clinics || clinics.length === 0) return null;
  return (
      <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg bg-white/60 px-3 py-2 text-xs shadow-sm">
        {clinics.map((clinic) => {
          const clinicId = clinic._id;
          if (!clinicId || clinicColorIndex[clinicId] === undefined)
            return null;
          const color = CLINIC_COLORS[clinicColorIndex[clinicId]];
                return (
            <span key={clinicId} className="inline-flex items-center gap-2">
              <span
                className="inline-block h-3 w-6 rounded"
                style={{
                  backgroundColor: color.bg,
                  border: `1px solid ${color.border}`,
                }}
              />
              <span style={{ color: "#555" }}>{clinic.name || clinicId}</span>
            </span>
                );
              })}
        </div>
    );
  }

                return (
    <div className={`flex h-full min-h-0 w-full ${className}`}>
      {/* Main */}
      <section className="flex h-full flex-1 flex-col overflow-hidden gap-3">
        {/* Calendar Container */}
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Doctor Profile Pictures - Above Calendar (for secretaries) */}
          {isSecretary && secretaryDoctors.length > 0 && (
            <div className="mb-3 flex items-center gap-4 rounded-xl bg-white/90 p-4 shadow-md overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setSelectedDoctor("ALL");
                  // Force a refetch by clearing the cache key
                  lastFetchRef.current = "";
                }}
                className={`flex flex-col items-center gap-2 flex-shrink-0 transition-all ${
                  selectedDoctor === "ALL" ? "opacity-100" : "opacity-60 hover:opacity-100"
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-white transition-all ${
                    selectedDoctor === "ALL"
                      ? "ring-2 ring-offset-2"
                      : ""
                  }`}
                  style={{
                    backgroundColor: selectedDoctor === "ALL" ? "#70C1E3" : "#9CA3AF",
                    ringColor: selectedDoctor === "ALL" ? "#70C1E3" : "transparent",
                  }}
                >
                  <span className="text-sm">T</span>
                    </div>
                <span className="text-xs font-medium text-center" style={{ color: "#1C1C1E", maxWidth: "60px" }}>
                  Todos
                </span>
              </button>
              {secretaryDoctors.map((doc) => {
                const doctorName = doc.fullName || doc.name || "Doctor";
                const initials = getInitials(doctorName);
                const isSelected = selectedDoctor === doc._id;
                return (
                  <button
                    key={doc._id}
                    type="button"
                    onClick={() => setSelectedDoctor(doc._id)}
                    className={`flex flex-col items-center gap-2 flex-shrink-0 transition-all ${
                      isSelected ? "opacity-100" : "opacity-60 hover:opacity-100"
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-white transition-all ${
                        isSelected
                          ? "ring-2 ring-offset-2"
                          : ""
                      }`}
                      style={{
                        backgroundColor: isSelected ? "#70C1E3" : "#6366F1",
                        ringColor: isSelected ? "#70C1E3" : "transparent",
                      }}
                    >
                      <span className="text-sm">{initials}</span>
                    </div>
                    <span className="text-xs font-medium text-center" style={{ color: "#1C1C1E", maxWidth: "80px" }}>
                      {doctorName.split(" ").slice(0, 2).join(" ")}
                    </span>
                  </button>
                );
              })}
          </div>
          )}
          
          {/* W12: compact clinic selector (dropdown) to save screen space —
              replaces the old row of avatar pills. Color swatch reflects the
              selected clinic's calendar color. */}
          {!isSecretary && clinics.length > 0 && (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-white/90 px-4 py-2 shadow-md">
              {selectedClinic !== "ALL" && (
                <span
                  className="h-3 w-3 rounded-full flex-shrink-0"
                  style={{
                    backgroundColor: (
                      CLINIC_COLORS[clinicColorIndex[selectedClinic] ?? 0] || {}
                    ).border,
                  }}
                  aria-hidden
                />
              )}
              <label
                htmlFor="calendar-clinic-select"
                className="text-sm font-medium flex-shrink-0"
                style={{ color: "#555" }}
              >
                Clínica:
              </label>
              <select
                id="calendar-clinic-select"
                value={selectedClinic}
                onChange={(e) => setSelectedClinic(e.target.value)}
                className="min-w-0 rounded-lg border px-3 py-1.5 text-sm"
                style={{ borderColor: "#E5E7EB", color: "#1C1C1E", maxWidth: "320px" }}
              >
                <option value="ALL">Todas las clínicas</option>
                {clinics.map((clinic) => (
                  <option key={clinic._id} value={clinic._id}>
                    {clinic.name || clinic._id}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex-1 min-h-0 flex flex-col">
            <Toolbar
              label={format(date, language === "es" ? "EEEE, d 'de' MMMM 'de' yyyy" : "EEEE, MMMM d, yyyy", {
                locale: dateFnsLocale,
              })}
              onNavigate={(action) => {
                if (action === "TODAY") {
                  setDate(new Date());
                } else if (action === "PREV") {
                  if (view === "month") {
                    const newDate = new Date(date);
                    newDate.setMonth(newDate.getMonth() - 1);
                    setDate(newDate);
                  } else if (view === "week") {
                    setDate(addDays(date, -7));
                  } else {
                    setDate(addDays(date, -1));
                  }
                } else if (action === "NEXT") {
                  if (view === "month") {
                    const newDate = new Date(date);
                    newDate.setMonth(newDate.getMonth() + 1);
                    setDate(newDate);
                  } else if (view === "week") {
                    setDate(addDays(date, 7));
                  } else {
                    setDate(addDays(date, 1));
                  }
                }
              }}
              onView={(v) => {
                setView(v);
              }}
            />
            <div className="flex-1 min-h-0 rounded-2xl bg-white/90 shadow-md overflow-hidden">
              <CustomResourceCalendar
                resources={resources}
                events={events}
                onEventClick={handleEventClick}
                onSlotClick={handleSlotClick}
                onEventDrop={handleEventDrop}
                onEventResize={handleEventResize}
                onDropRejected={(msg) => showToast(msg, "error")}
                date={date}
                onDateChange={setDate}
                view={view}
                clinicColorMap={clinicColorMap}
                vacations={vacations}
                workingHours={schedules}
                locale={dateFnsLocale}
              />
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={!!modal}
        onClose={() => handleCloseModal()}
      >
        {modal && (
          isSecretary ? (
            <SecretaryAppointmentForm
              secretaryDoctors={secretaryDoctors}
              appointmentTypes={appointmentTypes}
              initial={
                modal.type === "edit"
                  ? modal.data.appt
                  : modal.data.initialPatient
                  ? { patient: modal.data.initialPatient, doctorId: modal.data.initialPatient.doctorId }
                  : null
              }
              defaultStart={modal.data.start}
              defaultEnd={modal.data.end}
              requireOverride={!!modal.data.requireOverride}
              otherAppointmentsOnDay={modal.type === "edit" ? otherAppointmentsOnDayForModal : []}
              onSaved={async () => {
                // Clear cache so refetch gets fresh data (new/updated appointment is draggable right away)
                api.clearCache?.("/secretaries/me/appointments");
                const targetDoctorId = isSecretary 
                  ? (selectedDoctor !== "ALL" ? doctorId : undefined)
                  : undefined;
                await dispatch(
                  fetchAppointments({
                    doctorId: targetDoctorId,
                    ...range,
                    clinicId: selectedClinic !== "ALL" ? selectedClinic : undefined,
                  })
                );
              }}
              onDirtyChange={setFormHasData}
              onClose={handleCloseModal}
            />
          ) : (
          <AppointmentForm
            doctorId={doctorId}
              appointmentTypes={appointmentTypes}
            initial={
              modal.type === "edit"
                ? modal.data.appt
                : modal.data.initialPatient
                ? { patient: modal.data.initialPatient }
                : null
            }
            defaultStart={modal.data.start}
            defaultEnd={modal.data.end}
            requireOverride={!!modal.data.requireOverride}
              selectedClinic={
                selectedClinic !== "ALL" ? selectedClinic : undefined
              }
              clinics={clinics}
              otherAppointmentsOnDay={modal.type === "edit" ? otherAppointmentsOnDayForModal : []}
            onSaved={async () => {
                // Clear cache so refetch gets fresh data (new/updated appointment is draggable right away)
                api.clearCache?.("/doctors/me/appointments");
                await dispatch(
                  fetchAppointments({
                    doctorId,
                    ...range,
                    clinicId: selectedClinic,
                  })
                );
              }}
            onDirtyChange={setFormHasData}
            onClose={handleCloseModal}
          />
          )
        )}
      </Modal>

      {apptsLoading && (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
          <div className="rounded-xl bg-white/90 px-4 py-2 text-sm shadow">
            Cargando…
          </div>
        </div>
      )}
      <Toast toast={toast} onClose={hideToast} />
      <ConfirmDialog
        open={!!pendingAction}
        title={pendingAction?.title}
        onClose={() => setPendingAction(null)}
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          if (action?.type === "createAppointment") {
            setModal({
              type: "create",
              data: action.data,
            });
          } else if (action?.type === "overlap" && action.onConfirmed) {
            action.onConfirmed();
          } else if (action?.type === "moveResize" && action.onConfirmed) {
            action.onConfirmed();
          }
        }}
        message={pendingAction?.message || ""}
        confirmText="Confirmar"
        cancelText="Cancelar"
        confirmColor="#2563eb"
      />
      <ConfirmDialog
        open={showCloseConfirm}
        onClose={() => setShowCloseConfirm(false)}
        onConfirm={() => {
          setModal(null);
          setShowCloseConfirm(false);
          setFormHasData(false);
        }}
        title="Cambios sin guardar"
        message="Si cierras ahora se perderán los cambios. ¿Cerrar de todos modos?"
        confirmText="Cerrar"
        cancelText="Seguir editando"
        confirmColor="#DC2626"
      />
    </div>
  );
}

/** Modal content for creating an appointment from the Patients tab (no navigation). */
export function CreateAppointmentFormModal({
  patient,
  appointment,
  otherAppointmentsOnDay = [],
  isSecretary,
  secretaryDoctors = [],
  onSuccess,
  onClose,
}) {
  const authUser = useSelector((s) => s.auth.user);
  // Edit mode when an existing appointment is passed; the underlying form
  // switches to editing (and shows its Cancel button) whenever initial has _id.
  const editing = !!appointment?._id;
  const doctorId = isSecretary
    ? appointment?.doctor?._id ||
      (typeof appointment?.doctor === "string" ? appointment.doctor : null) ||
      appointment?.doctorId ||
      patient?.doctorId
    : authUser?._id;

  const [appointmentTypes, setAppointmentTypes] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // From Patients tab: no pre-filled time; user must pick date/time (blank field, then validate past)
  const defaultStart = null;
  const defaultEnd = null;

  const loadTypesAndClinics = useCallback(async () => {
    if (!doctorId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const [typesRes, clinicsRes] = await Promise.all([
        api.get(
          isSecretary
            ? `/appointment-types/doctor/${doctorId}`
            : "/appointment-types/me"
        ),
        api.get(
          isSecretary
            ? `/doctors/${doctorId}/clinics`
            : "/doctors/me/clinics"
        ),
      ]);
      const types =
        typesRes?.data?.data?.appointmentTypes ??
        typesRes?.data?.appointmentTypes ??
        [];
      const cl =
        clinicsRes?.data?.data?.clinics ??
        clinicsRes?.data?.clinics ??
        [];
      setAppointmentTypes(Array.isArray(types) ? types : []);
      setClinics(Array.isArray(cl) ? cl : []);
    } catch {
      setAppointmentTypes([]);
      setClinics([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [doctorId, isSecretary]);

  useEffect(() => {
    loadTypesAndClinics();
  }, [loadTypesAndClinics]);

  if (loading) {
    return (
      <div className="p-6 text-center text-gray-500">
        Cargando…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-6 text-center">
        <p className="mb-3 text-sm" style={{ color: "#DC2626" }}>
          No se pudieron cargar los tipos de cita y clínicas. Verifica tu conexión e intenta nuevamente.
        </p>
        <button
          type="button"
          onClick={loadTypesAndClinics}
          className="rounded-lg px-4 py-2 text-sm font-medium"
          style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (isSecretary) {
    return (
      <SecretaryAppointmentForm
        secretaryDoctors={secretaryDoctors}
        appointmentTypes={appointmentTypes}
        initial={editing ? appointment : { patient, doctorId: patient?.doctorId }}
        defaultStart={defaultStart}
        defaultEnd={defaultEnd}
        requireOverride={false}
        otherAppointmentsOnDay={editing ? otherAppointmentsOnDay : []}
        onSaved={onSuccess}
        onClose={onClose}
      />
    );
  }

  return (
    <AppointmentForm
      doctorId={doctorId}
      appointmentTypes={appointmentTypes}
      initial={editing ? appointment : { patient }}
      defaultStart={defaultStart}
      defaultEnd={defaultEnd}
      requireOverride={false}
      selectedClinic={undefined}
      clinics={clinics}
      otherAppointmentsOnDay={editing ? otherAppointmentsOnDay : []}
      onSaved={onSuccess}
      onClose={onClose}
    />
  );
}
