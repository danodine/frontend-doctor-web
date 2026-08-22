import React, { useEffect, useMemo, useState, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { format, parseISO, isToday, isTomorrow, startOfWeek, endOfWeek, startOfMonth, endOfMonth, isWithinInterval, addDays, addWeeks, addMonths, isPast, startOfDay } from "date-fns";
import { es } from "date-fns/locale";
import { fetchAppointments } from "../../redux/slices/appointmentsSlice";
import { fetchDoctorMe } from "../../redux/slices/doctorSlice";
import Toast, { useToast } from "../../components/ui/Toast";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { getInitials } from "../../utils/helpers";
import api from "../../utils/axiosInstance";
import { parseUTC } from "../../utils/dateUtils";
import { getAppointmentStatusStyle } from "../../constants/config";
import { useTranslation } from "../../hooks/useTranslation";
import VideoCallButton from "../../components/VideoCall/VideoCallButton";
import { CreateAppointmentFormModal } from "../../components/DoctorCalendar";

export default function Appointments() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const a = t.appointmentsPage || {};
  const c = t.common || {};
  const { toast, showToast, hideToast } = useToast();
  const { items: appointments, loading, error } = useSelector((s) => s.appointments);
  const doctor = useSelector((s) => s.doctor.me);
  const authUser = useSelector((s) => s.auth.user);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const isSecretary = userType === "secretary";
  
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState("ALL");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all"); // "all", "confirmed", "completed", "cancelled"
  // Appointment being edited/cancelled (same form the calendar uses).
  const [editingAppt, setEditingAppt] = useState(null);

  const doctorId = isSecretary ? (selectedDoctor !== "ALL" ? selectedDoctor : null) : (authUser?._id || doctor?._id);

  useEffect(() => {
    // Wait for userType to be determined
    if (!userType) return;
    
    // Only fetch doctor data if explicitly a doctor and we don't have doctorId
    if (userType === "doctor" && !doctorId) {
      dispatch(fetchDoctorMe());
    }
  }, [dispatch, doctorId, isSecretary, userType]);

  const doctorsLoadedRef = useRef(false);
  const doctorsFetchingRef = useRef(false);
  // Fetch doctors for secretaries
  useEffect(() => {
    if (!isSecretary || doctorsLoadedRef.current || doctorsFetchingRef.current) return;
    doctorsFetchingRef.current = true;
    api.get("/secretaries/me/doctors")
      .then(({ data }) => {
        const doctors = data?.data?.doctors || data?.doctors || data?.data || data || [];
        const doctorsList = Array.isArray(doctors) ? doctors : [];
        setSecretaryDoctors(doctorsList);
        if (doctorsList.length > 0 && selectedDoctor === "ALL") {
          setSelectedDoctor(doctorsList[0]._id);
        }
        doctorsLoadedRef.current = true;
      })
      .catch(() => {
        setSecretaryDoctors([]);
        doctorsLoadedRef.current = true;
      })
      .finally(() => {
        doctorsFetchingRef.current = false;
      });
  }, [isSecretary, selectedDoctor]);

  const appointmentsFetchRef = useRef(null);
  const lastFetchKeyRef = useRef("");
  useEffect(() => {
    const targetDoctorId = doctorId || (isSecretary && selectedDoctor !== "ALL" ? selectedDoctor : null);
    if (!targetDoctorId) return;
    
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
    const to = addMonths(now, 3).toISOString();
    
    // Create a unique key for this fetch to prevent duplicates
    const fetchKey = `${targetDoctorId}-${from}-${to}`;
    if (lastFetchKeyRef.current === fetchKey) return;
    lastFetchKeyRef.current = fetchKey;
    
    // Clear any pending fetch
    if (appointmentsFetchRef.current) {
      clearTimeout(appointmentsFetchRef.current);
    }
    
    // Debounce the fetch
    appointmentsFetchRef.current = setTimeout(() => {
      dispatch(fetchAppointments({
        doctorId: targetDoctorId,
        from,
        to,
      }));
    }, 500); // Increased from 300ms to 500ms to reduce request frequency
    
    return () => {
      if (appointmentsFetchRef.current) {
        clearTimeout(appointmentsFetchRef.current);
      }
    };
  }, [dispatch, doctorId, isSecretary, selectedDoctor]);

  // Filter appointments by search query and status
  const filteredAppointments = useMemo(() => {
    // Ensure appointments is an array
    if (!Array.isArray(appointments)) {
      console.warn("[Appointments] appointments is not an array:", appointments);
      return [];
    }
    let filtered = appointments;
    
    // Filter by status tab
    if (statusFilter !== "all") {
      filtered = filtered.filter((appt) => {
        const status = appt.status?.toLowerCase() || "";
        const isCancelled = status.includes("cancelled");
        if (statusFilter === "confirmed") return status === "confirmed" && !isCancelled;
        if (statusFilter === "completed") return status === "completed";
        if (statusFilter === "cancelled") return isCancelled;
        if (statusFilter === "rescheduled") return !!appt.rescheduledAt && !isCancelled;
        if (statusFilter === "past") {
          const rawStart =
            appt.start || appt.startTime || appt.startAt || appt.startDate || appt.dateTime || appt.date;
          if (!rawStart) return false;
          const d = parseUTC(rawStart);
          return !Number.isNaN(d.getTime()) && isPast(d) && !isToday(d);
        }
        return true;
      });
    }
    
    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((appt) => {
        const patientName = appt.patient?.fullName || appt.guestPatient?.fullName || appt.patientName || "";
        const patientId = appt.patient?.documentId || appt.guestPatient?.documentId || "";
        const appointmentType = appt.appointmentType?.name || "";
        const clinic = appt.clinic?.name || "";
        const reason = appt.reason || "";
        const doctorName = appt.doctor?.fullName || "";
        
        return (
          patientName.toLowerCase().includes(query) ||
          patientId.toLowerCase().includes(query) ||
          appointmentType.toLowerCase().includes(query) ||
          clinic.toLowerCase().includes(query) ||
          reason.toLowerCase().includes(query) ||
          doctorName.toLowerCase().includes(query)
        );
      });
    }
    
    return filtered;
  }, [appointments, searchQuery, statusFilter]);

  // Organize appointments by date sections
  const organizedAppointments = useMemo(() => {
    // Ensure filteredAppointments is an array
    if (!Array.isArray(filteredAppointments)) {
      console.warn("[Appointments] filteredAppointments is not an array:", filteredAppointments);
      return {
        today: [],
        tomorrow: [],
        nextWeek: [],
        nextMonth: [],
        later: [],
        past: [],
      };
    }

    const now = new Date();
    const today = startOfDay(now);
    const tomorrow = startOfDay(addDays(now, 1));
    const nextWeekStart = startOfWeek(addWeeks(now, 1), { weekStartsOn: 1 });
    const nextWeekEnd = endOfWeek(addWeeks(now, 1), { weekStartsOn: 1 });
    const nextMonthStart = startOfMonth(addMonths(now, 1));
    const nextMonthEnd = endOfMonth(addMonths(now, 1));

    const sections = {
      today: [],
      tomorrow: [],
      nextWeek: [],
      nextMonth: [],
      later: [],
      past: [],
    };

    filteredAppointments.forEach((appt) => {
      const rawStart = appt.start || appt.startTime || appt.startAt || appt.startDate || appt.dateTime || appt.date;
      if (!rawStart) return;
      
      const startDate = parseUTC(rawStart);
      if (Number.isNaN(startDate.getTime())) return;
      
      const apptDay = startOfDay(startDate);
      
      if (isPast(startDate) && !isToday(startDate)) {
        sections.past.push(appt);
      } else if (isToday(startDate)) {
        sections.today.push(appt);
      } else if (isTomorrow(startDate)) {
        sections.tomorrow.push(appt);
      } else if (isWithinInterval(apptDay, { start: nextWeekStart, end: nextWeekEnd })) {
        sections.nextWeek.push(appt);
      } else if (isWithinInterval(apptDay, { start: nextMonthStart, end: nextMonthEnd })) {
        sections.nextMonth.push(appt);
      } else {
        sections.later.push(appt);
      }
    });

    // Sort each section by date
    Object.keys(sections).forEach((key) => {
      sections[key].sort((a, b) => {
        const dateA = parseUTC(a.start || a.startTime || a.startAt || a.startDate || a.dateTime || a.date);
        const dateB = parseUTC(b.start || b.startTime || b.startAt || b.startDate || b.dateTime || b.date);
        return dateA - dateB;
      });
    });

    return sections;
  }, [filteredAppointments]);

  const getAppointmentDate = (appt) => {
    const rawStart = appt.start || appt.startTime || appt.startAt || appt.startDate || appt.dateTime || appt.date;
    if (!rawStart) return null;
    return parseUTC(rawStart);
  };

  // Other appointments the same day (for the edit form's overlap check).
  const sameDayAppointments = (appt) => {
    const target = getAppointmentDate(appt);
    if (!target) return [];
    const targetDay = startOfDay(target).getTime();
    return (appointments || []).filter((x) => {
      if (!x || x._id === appt._id) return false;
      const d = getAppointmentDate(x);
      return d && startOfDay(d).getTime() === targetDay;
    });
  };

  const reloadAppointments = () => {
    const targetDoctorId =
      doctorId || (isSecretary && selectedDoctor !== "ALL" ? selectedDoctor : null);
    if (!targetDoctorId) return;
    api.clearCache?.(isSecretary ? "/secretaries/me/appointments" : "/doctors/me/appointments");
    lastFetchKeyRef.current = ""; // let the guard allow a fresh fetch
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
    const to = addMonths(now, 3).toISOString();
    dispatch(fetchAppointments({ doctorId: targetDoctorId, from, to }));
  };

  // Status filter tabs shown to doctor + secretary.
  const STATUS_TABS = [
    { key: "all", label: a.filterAll || "Todas" },
    { key: "confirmed", label: a.filterScheduled || "Agendadas" },
    { key: "rescheduled", label: a.filterRescheduled || "Reagendadas" },
    { key: "completed", label: a.filterCompleted || a.completed || "Completadas" },
    { key: "cancelled", label: a.filterCancelled || a.cancelled || "Canceladas" },
    { key: "past", label: a.filterPast || a.past || "Pasadas" },
  ];

  const getAppointmentTime = (appt) => {
    const date = getAppointmentDate(appt);
    if (!date) return "";
    return format(date, "HH:mm");
  };

  const getAppointmentEndTime = (appt) => {
    const rawEnd = appt.end || appt.endTime || appt.endAt || appt.endDate;
    if (!rawEnd) {
      const start = getAppointmentDate(appt);
      if (!start) return "";
      const duration = appt.duration || appt.appointmentType?.defaultDurationMinutes || 30;
      const end = new Date(start.getTime() + duration * 60000);
      return format(end, "HH:mm");
    }
    return format(parseUTC(rawEnd), "HH:mm");
  };

  const renderAppointmentCard = (appt) => {
    const date = getAppointmentDate(appt);
    const patientName = appt.patient?.fullName || appt.guestPatient?.fullName || a.guestPatient;
    const appointmentType = appt.appointmentType?.name || a.appointment;
    const clinic = appt.clinic?.name || a.noClinic;
    const reason = appt.reason || "";
    
    return (
      <div
        key={appt._id}
        className="rounded-xl border bg-white/90 p-4 shadow-sm transition-shadow hover:shadow-md"
        style={{ borderColor: "#E5E7EB" }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="mb-2 flex items-center gap-2">
              <div className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                {patientName}
              </div>
              {appt.patient && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs" style={{ color: "#1C1C1E" }}>
                  {a.registered}
                </span>
              )}
              {appt.guestPatient && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs" style={{ color: "#1C1C1E" }}>
                  {a.guest}
                </span>
              )}
              {/* M18: relation to the account holder (family booking) */}
              {appt.guestPatient?.relationship && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs" style={{ color: "#1C1C1E" }}>
                  {appt.guestPatient.relationship}
                </span>
              )}
              {/* S10/W9: appointment status badge */}
              {(() => {
                const st = getAppointmentStatusStyle(appt.status, {
                  rescheduled: !!appt.rescheduledAt,
                });
                return (
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{ color: st.color, backgroundColor: st.bgColor }}
                  >
                    {st.label}
                  </span>
                );
              })()}
            </div>
            
            <div className="mb-2 space-y-1">
              <div className="flex items-center gap-2 text-sm">
                <span style={{ color: "#555" }}>{a.type}</span>
                <span className="font-medium" style={{ color: "#1C1C1E" }}>
                  {appointmentType}
                </span>
              </div>
              
              {date && (
                <div className="flex items-center gap-2 text-sm">
                  <span style={{ color: "#555" }}>{a.date}</span>
                  <span className="font-medium" style={{ color: "#1C1C1E" }}>
                    {format(date, "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })}
                  </span>
                </div>
              )}
              
              <div className="flex items-center gap-2 text-sm">
                <span style={{ color: "#555" }}>{a.time}</span>
                <span className="font-medium" style={{ color: "#1C1C1E" }}>
                  {getAppointmentTime(appt)} - {getAppointmentEndTime(appt)}
                </span>
              </div>
              
              {/* Video appointment → show it's online; in-person → consultorio. */}
              {appt.isOnline ? (
                <div className="flex items-center gap-2 text-sm">
                  <span style={{ color: "#555" }}>{a.modality || "Modalidad"}</span>
                  <span className="font-medium" style={{ color: "#1C7C54" }}>
                    {a.videoAppointment || "Videollamada"}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm">
                  <span style={{ color: "#555" }}>{a.clinic}</span>
                  <span className="font-medium" style={{ color: "#1C1C1E" }}>
                    {appt.clinic?.locationReference
                      ? `${clinic} — ${appt.clinic.locationReference}`
                      : clinic}
                  </span>
                </div>
              )}

              {reason && (
                <div className="flex items-center gap-2 text-sm">
                  <span style={{ color: "#555" }}>{a.reason}</span>
                  <span className="font-medium" style={{ color: "#1C1C1E" }}>
                    {reason}
                  </span>
                </div>
              )}

              {(appt.status || "").includes("cancelled") && appt.cancellationReason && (
                <div className="flex items-center gap-2 text-sm">
                  <span style={{ color: "#991B1B" }}>
                    {a.cancellationReason || "Motivo de cancelación:"}
                  </span>
                  <span className="font-medium" style={{ color: "#991B1B" }}>
                    {appt.cancellationReason}
                  </span>
                </div>
              )}
            </div>
          </div>
          
          <div className="flex flex-col gap-2">
            {/* Video appointment → join button (5-min window enforced inside). */}
            {appt.isOnline && !(appt.status || "").includes("cancelled") && (
              <VideoCallButton appointment={appt} size="sm" />
            )}
            {/* Modify / cancel — same form the calendar uses. */}
            {!(appt.status || "").includes("cancelled") && (
              <button
                onClick={() => setEditingAppt(appt)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium shadow-sm transition-shadow hover:shadow-md"
                style={{ backgroundColor: "#E5E7EB", color: "#1C1C1E" }}
              >
                {a.edit || "Modificar"}
              </button>
            )}
            {appt.patient && (
              <button
                onClick={() => setSelectedPatient(appt.patient)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium shadow-sm transition-shadow hover:shadow-md"
                style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
              >
                {a.viewPatient}
              </button>
            )}
            {appt.guestPatient && (
              <button
                onClick={() => setSelectedPatient(appt.guestPatient)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium shadow-sm transition-shadow hover:shadow-md"
                style={{ backgroundColor: "#F59E0B", color: "#1C1C1E" }}
              >
                {a.viewGuest}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderSection = (title, appointments, emptyMessage) => {
    if (appointments.length === 0) return null;
    
    return (
      <div className="mb-6">
        <h2 className="mb-4 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          {title}
        </h2>
        <div className="flex flex-col gap-4">
          {appointments.map(renderAppointmentCard)}
        </div>
      </div>
    );
  };

  const renderPatientModal = () => {
    if (!selectedPatient) return null;

    const patient = selectedPatient;
    const isGuest = !patient._id;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={() => setSelectedPatient(null)}>
        <div
          className="w-full max-w-2xl rounded-lg bg-white/95 px-8 py-12 shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-hide"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold" style={{ color: "#1C1C1E" }}>
              {isGuest ? a.guestInfo : a.patientInfo}
            </h2>
            <button
              onClick={() => setSelectedPatient(null)}
              className="rounded-lg p-2 transition-colors hover:bg-gray-100"
              style={{ color: "#555" }}
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="space-y-4">
            {/* Basic Information */}
            <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: "#E5E7EB" }}>
              <h3 className="mb-3 text-sm font-semibold uppercase" style={{ color: "#555" }}>
                {a.personalInfo}
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <span className="text-xs" style={{ color: "#555" }}>{a.fullName}</span>
                  <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                    {patient.fullName || "N/A"}
                  </p>
                </div>
                {patient.documentId && (
                  <div>
                    <span className="text-xs" style={{ color: "#555" }}>{a.document}</span>
                    <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                      {patient.documentId}
                    </p>
                  </div>
                )}
                {patient.email && (
                  <div>
                    <span className="text-xs" style={{ color: "#555" }}>{t.myProfile?.email || "Email"}</span>
                    <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                      {patient.email}
                    </p>
                  </div>
                )}
                {patient.phone && (
                  <div>
                    <span className="text-xs" style={{ color: "#555" }}>{t.myProfile?.phone || "Teléfono"}</span>
                    <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                      {patient.phone}
                    </p>
                  </div>
                )}
                {patient.dateOfBirth && (
                  <div>
                    <span className="text-xs" style={{ color: "#555" }}>{a.birthDate}</span>
                    <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                      {format(new Date(patient.dateOfBirth), "dd/MM/yyyy")}
                    </p>
                  </div>
                )}
                {patient.gender && (
                  <div>
                    <span className="text-xs" style={{ color: "#555" }}>{a.gender}</span>
                    <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                      {patient.gender}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Address */}
            {patient.address && (patient.address.street || patient.address.city || patient.address.country) && (
              <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: "#E5E7EB" }}>
                <h3 className="mb-3 text-sm font-semibold uppercase" style={{ color: "#555" }}>
                  {a.address}
                </h3>
                <div className="space-y-2">
                  {patient.address.street && (
                    <p className="text-sm" style={{ color: "#1C1C1E" }}>
                      <span className="font-medium" style={{ color: "#555" }}>{a.street} </span>
                      {patient.address.street}
                    </p>
                  )}
                  {patient.address.city && (
                    <p className="text-sm" style={{ color: "#1C1C1E" }}>
                      <span className="font-medium" style={{ color: "#555" }}>{a.city} </span>
                      {patient.address.city}
                    </p>
                  )}
                  {patient.address.state && (
                    <p className="text-sm" style={{ color: "#1C1C1E" }}>
                      <span className="font-medium" style={{ color: "#555" }}>{a.stateProvince} </span>
                      {patient.address.state}
                    </p>
                  )}
                  {patient.address.country && (
                    <p className="text-sm" style={{ color: "#1C1C1E" }}>
                      <span className="font-medium" style={{ color: "#555" }}>{a.country} </span>
                      {patient.address.country}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Medical Information */}
            {!isGuest && patient.profile && (
              <>
                {patient.profile.bloodType && (
                  <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: "#E5E7EB" }}>
                    <h3 className="mb-3 text-sm font-semibold uppercase" style={{ color: "#555" }}>
                      {a.medicalInfo}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <span className="text-xs" style={{ color: "#555" }}>{a.bloodType}</span>
                        <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                          {patient.profile.bloodType}
                        </p>
                      </div>
                      {patient.profile.height && (
                        <div>
                          <span className="text-xs" style={{ color: "#555" }}>{a.height}</span>
                          <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                            {patient.profile.height} cm
                          </p>
                        </div>
                      )}
                      {patient.profile.weight && (
                        <div>
                          <span className="text-xs" style={{ color: "#555" }}>{a.weight}</span>
                          <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
                            {patient.profile.weight} kg
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {patient.profile.medicalConditions && patient.profile.medicalConditions.length > 0 && (
                  <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: "#E5E7EB" }}>
                    <h3 className="mb-3 text-sm font-semibold uppercase" style={{ color: "#555" }}>
                      {a.medicalConditions}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {patient.profile.medicalConditions.map((condition, idx) => (
                        <span
                          key={idx}
                          className="rounded-full bg-blue-100 px-3 py-1 text-xs"
                          style={{ color: "#1C1C1E" }}
                        >
                          {condition.name || condition}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {patient.profile.vaccines && patient.profile.vaccines.length > 0 && (
                  <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: "#E5E7EB" }}>
                    <h3 className="mb-3 text-sm font-semibold uppercase" style={{ color: "#555" }}>
                      {a.vaccines}
                    </h3>
                    <div className="space-y-2">
                      {patient.profile.vaccines.map((vaccine, idx) => (
                        <div key={idx} className="flex items-center justify-between">
                          <span className="text-sm" style={{ color: "#1C1C1E" }}>
                            {vaccine.name || vaccine}
                          </span>
                          {vaccine.date && (
                            <span className="text-xs" style={{ color: "#555" }}>
                              {format(new Date(vaccine.date), "dd/MM/yyyy")}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Action Button */}
            {!isGuest && patient._id && (
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setSelectedPatient(null);
                    window.open(`/pacientes/${patient._id}`, '_blank');
                  }}
                  className="rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md"
                  style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
                >
                  {a.viewFullHistory}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full h-full overflow-y-auto px-4 pt-0 scrollbar-hide">
      <div className="sticky top-0 z-10 mb-6 rounded-2xl bg-white/90 p-6 shadow-sm w-full">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: "#1C1C1E" }}>
              {a.pageTitle}
            </h1>
            <p className="text-sm mt-1" style={{ color: "#555" }}>
              {a.pageSubtitle}
            </p>
          </div>
        </div>
        
        {/* Filters for secretaries */}
        {isSecretary && secretaryDoctors.length > 0 && (
          <div className="mb-4 space-y-4">
            {/* Professional Selection with Profile Pictures */}
            <div>
              <label className="block text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>
                {a.professional}
              </label>
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={() => setSelectedDoctor("ALL")}
                  className={`flex flex-col items-center gap-2 transition-all ${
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
                  <span className="text-xs font-medium" style={{ color: "#1C1C1E" }}>
                    {a.all}
                  </span>
                </button>
                {(Array.isArray(secretaryDoctors) ? secretaryDoctors : []).map((doc) => {
                  if (!doc || !doc._id) return null;
                  const doctorName = doc.fullName || doc.name || "Doctor";
                  const initials = getInitials(doctorName);
                  const isSelected = selectedDoctor === doc._id;
                  return (
                    <button
                      key={doc._id}
                      onClick={() => setSelectedDoctor(doc._id)}
                      className={`flex flex-col items-center gap-2 transition-all ${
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
            </div>
            
          </div>
        )}

        {/* Status filter tabs (doctor + secretary) */}
        <div className="mb-4 flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className="rounded-full px-4 py-1.5 text-sm font-medium transition-colors"
                style={{
                  backgroundColor: active ? "#70C1E3" : "#F3F4F6",
                  color: "#1C1C1E",
                  border: `1px solid ${active ? "#70C1E3" : "#E5E7EB"}`,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            placeholder={a.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border bg-white px-4 py-3 pl-10 text-sm outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-blue-200"
            style={{
              borderColor: "#CCCCCC",
              color: "#1C1C1E",
            }}
          />
          <svg
            className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2"
            style={{ color: "#A9A9A9" }}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
      </div>

      <div className="pb-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-sm" style={{ color: "#555" }}>
              {a.loadingAppointments}
            </div>
          </div>
        ) : error ? (
          <div className="rounded-xl bg-red-50 px-4 py-3 text-sm" style={{ color: "#DC2626" }}>
            {error}
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="rounded-xl border bg-white/90 px-6 py-12 text-center" style={{ borderColor: "#E5E7EB" }}>
            <p className="text-sm" style={{ color: "#555" }}>
              {searchQuery ? a.noAppointmentsSearch : a.noAppointments}
            </p>
          </div>
        ) : (
          <>
            {renderSection(a.today, organizedAppointments.today, a.noToday)}
            {renderSection(a.tomorrow, organizedAppointments.tomorrow, a.noTomorrow)}
            {renderSection(a.nextWeek, organizedAppointments.nextWeek, a.noNextWeek)}
            {renderSection(a.nextMonth, organizedAppointments.nextMonth, a.noNextMonth)}
            {renderSection(a.later, organizedAppointments.later, a.noLater)}
            {renderSection(a.past, organizedAppointments.past, a.noPast)}
          </>
        )}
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
      {renderPatientModal()}
      {editingAppt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 sm:p-8"
          onClick={() => setEditingAppt(null)}
        >
          <div
            className="w-full max-w-2xl rounded-lg bg-white/95 p-6 shadow-2xl max-h-[92vh] overflow-y-auto scrollbar-hide"
            onClick={(e) => e.stopPropagation()}
          >
            <CreateAppointmentFormModal
              appointment={editingAppt}
              otherAppointmentsOnDay={sameDayAppointments(editingAppt)}
              isSecretary={isSecretary}
              secretaryDoctors={secretaryDoctors}
              onSuccess={() => {
                setEditingAppt(null);
                reloadAppointments();
              }}
              onClose={() => setEditingAppt(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
