// src/pages/Dashboard/SecretaryDoctors.jsx
import React, { useEffect, useState, useRef } from "react";
import { useSelector } from "react-redux";
import api from "../../utils/axiosInstance";
import { getInitials } from "../../utils/helpers";
import { parseUTC } from "../../utils/dateUtils";
import Toast, { useToast } from "../../components/ui/Toast";
import { useTranslation } from "../../hooks/useTranslation";
import { getSpecialtyLabel } from "../../constants/specialties";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

export default function SecretaryDoctors() {
  const { t, language } = useTranslation();
  const s = t.secretaryDoctors || {};
  const { toast, showToast, hideToast } = useToast();
  const authUser = useSelector((s) => s.auth.user);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [doctorDetails, setDoctorDetails] = useState({}); // { doctorId: { clinics, types, schedules, vacations } }
  const [selectedDoctor, setSelectedDoctor] = useState(null); // Selected doctor for modal
  const [searchQuery, setSearchQuery] = useState("");
  const [doctorEmail, setDoctorEmail] = useState("");
  const [sendingRequest, setSendingRequest] = useState(false);
  const [linkRequests, setLinkRequests] = useState([]);
  const [linkRequestsLoading, setLinkRequestsLoading] = useState(false);

  const doctorsLoadedRef = useRef(false);
  const doctorsFetchingRef = useRef(false);

  // Fetch doctors
  useEffect(() => {
    if (userType !== "secretary" || doctorsLoadedRef.current || doctorsFetchingRef.current) return;
    doctorsFetchingRef.current = true;
    setDoctorsLoading(true);
    
    api.get("/secretaries/me/doctors")
      .then(({ data }) => {
        const doctors = data?.data?.doctors || data?.doctors || data?.data || data || [];
        const doctorsList = Array.isArray(doctors) ? doctors : [];
        setSecretaryDoctors(doctorsList);
        doctorsLoadedRef.current = true;
      })
      .catch((err) => {
        showToast(getUserFacingErrorMessage(err, s.errorLoadingDoctors || "No se pudieron cargar los médicos."), "error");
        setSecretaryDoctors([]);
      })
      .finally(() => {
        setDoctorsLoading(false);
        doctorsFetchingRef.current = false;
      });
  }, [userType, showToast]);

  const fetchLinkRequests = () => {
    if (userType !== "secretary") return;
    setLinkRequestsLoading(true);
    api
      .get("/secretaries/me/doctor-link-requests")
      .then(({ data }) => {
        const list = data?.data?.linkRequests || data?.linkRequests || [];
        setLinkRequests(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        showToast(getUserFacingErrorMessage(err, "No se pudieron cargar las solicitudes de vinculación."), "error");
        setLinkRequests([]);
      })
      .finally(() => setLinkRequestsLoading(false));
  };

  useEffect(() => {
    if (userType === "secretary") fetchLinkRequests();
  }, [userType]);

  const handleSendDoctorLinkRequest = () => {
    const email = (doctorEmail || "").trim();
    if (!email) {
      showToast(s.doctorEmailPlaceholder ? "Ingresa el email del doctor." : "Enter doctor email.", "error");
      return;
    }
    setSendingRequest(true);
    api
      .post("/secretaries/me/doctor-link-requests", { email })
      .then(() => {
        setDoctorEmail("");
        showToast(s.requestSentSuccess || "Solicitud enviada.", "success");
        fetchLinkRequests();
      })
      .catch((err) => {
        const msg = err?.response?.data?.message || err?.response?.data?.error?.message || err?.message || "";
        const lower = (msg || "").toLowerCase();
        let userMsg = msg;
        if (err?.response?.status === 404 || lower.includes("not found") || lower.includes("no active doctor")) userMsg = s.doctorNotFound || "No se encontró un doctor con ese email.";
        else if (err?.response?.status === 400) {
          if (lower.includes("already linked") || lower.includes("ya vinculad")) userMsg = s.alreadyLinked || "Ya estás vinculada a ese doctor.";
          else if (lower.includes("pending") || lower.includes("pendiente")) userMsg = s.alreadyPending || "Ya existe una solicitud pendiente.";
        }
        showToast(userMsg || s.errorSendingRequest || "Error al enviar la solicitud.", "error");
      })
      .finally(() => setSendingRequest(false));
  };

  // Fetch detailed information for a doctor when expanded.
  // Always refetch on open (no "already loaded" early-return): the doctor can
  // change schedules/clinics at any time, and caching this in component state
  // for the whole session was the reported "el horario no se actualiza" bug.
  // Previously-loaded data stays on screen while the refresh runs.
  const fetchDoctorDetails = async (doctorId) => {
    let anyFailed = false;
    const failedFallback = (payload) => () => {
      anyFailed = true;
      return { data: { data: payload } };
    };

    try {
      const [clinicsRes, typesRes, schedulesRes, vacationsRes] = await Promise.all([
        api.get(`/doctors/${doctorId}/clinics`).catch(failedFallback({ clinics: [] })),
        api.get(`/appointment-types/doctor/${doctorId}`).catch(failedFallback({ appointmentTypes: [] })),
        api.get(`/schedules/doctor/${doctorId}`).catch(failedFallback({ schedules: [] })),
        api.get(`/vacations/me?doctorId=${doctorId}`).catch(failedFallback({ vacations: [] }))
      ]);

      const clinics = clinicsRes?.data?.data?.clinics || clinicsRes?.data?.clinics || [];
      const types = typesRes?.data?.data?.appointmentTypes || typesRes?.data?.appointmentTypes || [];
      const schedules = schedulesRes?.data?.data?.schedules || schedulesRes?.data?.schedules || [];
      const vacations = vacationsRes?.data?.data?.vacations || vacationsRes?.data?.vacations || [];

      setDoctorDetails(prev => ({
        ...prev,
        [doctorId]: {
          clinics: Array.isArray(clinics) ? clinics : [],
          appointmentTypes: Array.isArray(types) ? types : [],
          schedules: Array.isArray(schedules) ? schedules : [],
          vacations: Array.isArray(vacations) ? vacations : [],
        }
      }));

      // Surface partial failures instead of silently rendering "No hay
      // horarios configurados" for data that actually exists.
      if (anyFailed) {
        showToast(
          s.errorLoadingDetails || "No se pudo cargar parte de la información del médico.",
          "error",
        );
      }
    } catch (err) {
      console.error("Error fetching doctor details:", err);
      showToast(
        getUserFacingErrorMessage(err, s.errorLoadingDetails || "No se pudo cargar la información del médico."),
        "error",
      );
    }
  };

  const handleOpenDoctorModal = (doctor) => {
    setSelectedDoctor(doctor);
    fetchDoctorDetails(doctor._id);
  };

  const handleCloseDoctorModal = () => {
    setSelectedDoctor(null);
  };

  const filteredDoctors = secretaryDoctors.filter((doctor) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      doctor.fullName?.toLowerCase().includes(query) ||
      doctor.email?.toLowerCase().includes(query) ||
      getSpecialtyLabel(doctor.profession, language).toLowerCase().includes(query) ||
      doctor.subSpecialties?.some(s => s.toLowerCase().includes(query))
    );
  });

  const weekdayNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

  if (userType !== "secretary") {
    return (
      <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
        <div className="rounded-2xl bg-white/90 p-6 shadow-sm">
          <p className="text-sm" style={{ color: "#555" }}>
            Esta página solo está disponible para secretarias.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
      {/* Header */}
      <div className="sticky top-0 z-10 mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full">
        <h1 className="text-xl sm:text-2xl font-bold mb-2" style={{ color: "#1C1C1E" }}>
          Doctores
        </h1>
        <p className="text-sm" style={{ color: "#555" }}>
          Información completa de los doctores que gestionas
        </p>
      </div>

      {/* Add doctor by email (link request) */}
      <div className="mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm border" style={{ borderColor: "#E5E7EB" }}>
        <h2 className="text-base sm:text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
          {s.addDoctorByEmail || "Solicitar vincular con un doctor"}
        </h2>
        <p className="text-sm mb-3" style={{ color: "#555" }}>
          {s.addDoctorByEmailDescription || "Ingresa el email del doctor. Se enviará una solicitud que el doctor podrá aceptar o rechazar."}
        </p>
        <div className="flex gap-2 flex-wrap">
          <input
            type="email"
            placeholder={s.doctorEmailPlaceholder || "doctor@ejemplo.com"}
            value={doctorEmail}
            onChange={(e) => setDoctorEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleSendDoctorLinkRequest())}
            className="flex-1 min-w-[200px] rounded-xl border bg-white px-4 py-3 text-sm outline-none placeholder:text-gray-400 focus:ring-2"
            style={{ borderColor: "#CCCCCC", color: "#1C1C1E" }}
          />
          <button
            type="button"
            onClick={handleSendDoctorLinkRequest}
            disabled={sendingRequest}
            className="rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-60 transition-opacity"
            style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
          >
            {sendingRequest ? (s.sendingRequest || "Enviando...") : (s.sendRequest || "Enviar solicitud")}
          </button>
        </div>
      </div>

      {/* My link requests */}
      <div className="mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm border" style={{ borderColor: "#E5E7EB" }}>
        <h2 className="text-base sm:text-lg font-semibold mb-1" style={{ color: "#1C1C1E" }}>
          {s.myLinkRequests || "Mis solicitudes de vinculación"}
        </h2>
        {linkRequestsLoading ? (
          <p className="text-sm py-4" style={{ color: "#555" }}>{s.loadingRequests || "Cargando solicitudes..."}</p>
        ) : linkRequests.length === 0 ? (
          <p className="text-sm py-4" style={{ color: "#555" }}>{s.noLinkRequests || "No tienes solicitudes de vinculación."}</p>
        ) : (
          <ul className="space-y-2 max-h-48 overflow-y-auto">
            {linkRequests.map((req) => {
              const doctor = req.doctor && typeof req.doctor === "object" ? req.doctor : null;
              const doctorName = doctor?.fullName || doctor?.name || doctor?.email || "Doctor";
              const doctorEmailVal = doctor?.email || "";
              const status = (req.status || "pending").toLowerCase();
              const statusLabel = status === "accepted" ? (s.requestAccepted || "Aceptada") : status === "rejected" ? (s.requestRejected || "Rechazada") : (s.requestPending || "Pendiente");
              return (
                <li key={req._id} className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 min-w-0" style={{ borderColor: "#E5E7EB" }}>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate" style={{ color: "#1C1C1E" }}>{doctorName}</div>
                    {doctorEmailVal && <div className="text-sm truncate" style={{ color: "#555" }}>{doctorEmailVal}</div>}
                  </div>
                  <span
                    className="flex-shrink-0 text-xs font-medium px-2 py-1 rounded-full"
                    style={{
                      backgroundColor: status === "accepted" ? "rgba(34, 197, 94, 0.2)" : status === "rejected" ? "rgba(239, 68, 68, 0.2)" : "rgba(245, 158, 11, 0.2)",
                      color: status === "accepted" ? "#15803d" : status === "rejected" ? "#b91c1c" : "#b45309",
                    }}
                  >
                    {statusLabel}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Search */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="Buscar por nombre, email, profesión o especialidad..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-xl border bg-white px-4 py-3 text-sm outline-none placeholder:text-gray-400 focus:ring-2"
          style={{
            borderColor: "#CCCCCC",
            color: "#1C1C1E",
          }}
        />
      </div>

      {/* Loading */}
      {doctorsLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-sm" style={{ color: "#555" }}>
            Cargando doctores...
          </div>
        </div>
      ) : filteredDoctors.length === 0 ? (
        <div className="rounded-2xl bg-white/90 p-6 shadow-sm text-center">
          <p className="text-sm" style={{ color: "#555" }}>
            {searchQuery.trim() ? "No se encontraron doctores" : "No tienes doctores asociados"}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDoctors.map((doctor) => {
            const doctorId = doctor._id;
            const doctorName = doctor.fullName || doctor.name || "Doctor";
            const initials = getInitials(doctorName);

            return (
              <div
                key={doctorId}
                className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm border cursor-pointer transition-all hover:shadow-md"
                style={{ borderColor: "#E5E7EB" }}
                onClick={() => handleOpenDoctorModal(doctor)}
              >
                {/* Doctor Header */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-3 flex-1">
                    <div
                      className="w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center font-bold text-white flex-shrink-0"
                      style={{ backgroundColor: "#6366F1" }}
                    >
                      <span className="text-sm sm:text-lg">{initials}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg sm:text-xl font-semibold truncate" style={{ color: "#1C1C1E" }}>
                        {doctorName}
                      </h3>
                      {doctor.email && (
                        <p className="text-xs sm:text-sm truncate" style={{ color: "#555" }}>
                          {doctor.email}
                        </p>
                      )}
                      {doctor.phone && (
                        <p className="text-xs sm:text-sm truncate" style={{ color: "#555" }}>
                          📞 {doctor.phone}
                        </p>
                      )}
                      {doctor.profession && (
                        <p className="text-xs sm:text-sm mt-1" style={{ color: "#555" }}>
                          {getSpecialtyLabel(doctor.profession, language)}
                        </p>
                      )}
                      {doctor.subSpecialties && doctor.subSpecialties.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {doctor.subSpecialties.slice(0, 3).map((spec, idx) => (
                            <span
                              key={idx}
                              className="text-xs px-2 py-0.5 rounded-full bg-blue-100"
                              style={{ color: "#1C1C1E" }}
                            >
                              {spec}
                            </span>
                          ))}
                          {doctor.subSpecialties.length > 3 && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100" style={{ color: "#555" }}>
                              +{doctor.subSpecialties.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenDoctorModal(doctor);
                    }}
                    className="rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: "rgba(112, 193, 227, 0.1)",
                      color: "#1C1C1E",
                    }}
                  >
                    Ver detalles
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Doctor Details Modal */}
      {selectedDoctor && (
        <DoctorDetailsModal
          doctor={selectedDoctor}
          details={doctorDetails[selectedDoctor._id] || { clinics: [], appointmentTypes: [], schedules: [], vacations: [] }}
          onClose={handleCloseDoctorModal}
          weekdayNames={weekdayNames}
        />
      )}

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}

// Modal Component for Doctor Details
function DoctorDetailsModal({ doctor, details, onClose, weekdayNames }) {
  const doctorName = doctor.fullName || doctor.name || "Doctor";
  const initials = getInitials(doctorName);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 sm:p-8"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-lg bg-white/95 shadow-2xl overflow-hidden flex flex-col pt-12 pb-12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-center gap-4">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center font-bold text-white flex-shrink-0"
              style={{ backgroundColor: "#6366F1" }}
            >
              <span className="text-xl">{initials}</span>
            </div>
            <div>
              <h2 className="text-2xl font-bold" style={{ color: "#1C1C1E" }}>
                {doctorName}
              </h2>
              {doctor.profession && (
                <p className="text-sm mt-1" style={{ color: "#555" }}>
                  {getSpecialtyLabel(doctor.profession, language)}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
            style={{ color: "#555" }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Contact Information */}
          <div>
            <h3 className="text-lg font-semibold mb-3" style={{ color: "#1C1C1E" }}>
              Información de Contacto
            </h3>
            <div className="space-y-2">
              {doctor.email && (
                <div className="flex items-center gap-2 text-sm" style={{ color: "#555" }}>
                  <span>📧</span>
                  <span>{doctor.email}</span>
                </div>
              )}
              {doctor.phone && (
                <div className="flex items-center gap-2 text-sm" style={{ color: "#555" }}>
                  <span>📞</span>
                  <span>{doctor.phone}</span>
                </div>
              )}
              {doctor.subSpecialties && doctor.subSpecialties.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {doctor.subSpecialties.map((spec, idx) => (
                    <span
                      key={idx}
                      className="text-xs px-3 py-1 rounded-full bg-blue-100"
                      style={{ color: "#1C1C1E" }}
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Working Hours */}
          <div>
            <h3 className="text-lg font-semibold mb-3" style={{ color: "#1C1C1E" }}>
              Horarios de Trabajo ({details.schedules.length})
            </h3>
            {details.schedules.length === 0 ? (
              <p className="text-sm text-gray-500">No hay horarios configurados</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {details.schedules.map((schedule) => {
                  const clinicName = details.clinics.find(c => c._id === schedule.clinic)?.name || "Todas las clínicas";
                  return (
                    <div
                      key={schedule._id}
                      className="rounded-lg border p-3"
                      style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}
                    >
                      <div className="font-medium text-sm" style={{ color: "#1C1C1E" }}>
                        {weekdayNames[schedule.weekday]} - {schedule.startTime} a {schedule.endTime}
                      </div>
                      <div className="text-xs mt-1" style={{ color: "#555" }}>
                        Clínica: {clinicName}
                        {schedule.locationId && ` • ${schedule.locationId}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clinics */}
          <div>
            <h3 className="text-lg font-semibold mb-3" style={{ color: "#1C1C1E" }}>
              Clínicas ({details.clinics.length})
            </h3>
            {details.clinics.length === 0 ? (
              <p className="text-sm text-gray-500">No hay clínicas asociadas</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {details.clinics.map((clinic) => (
                  <div
                    key={clinic._id}
                    className="rounded-lg border p-3"
                    style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}
                  >
                    <div className="font-medium text-sm" style={{ color: "#1C1C1E" }}>
                      {clinic.name || clinic._id}
                    </div>
                    {(clinic.locationReference || clinic.googleMapsLink) && (
                      <div className="text-xs mt-1 break-words" style={{ color: "#555" }}>
                        {clinic.locationReference && <span>{clinic.locationReference}</span>}
                        {clinic.googleMapsLink && (
                          <a href={clinic.googleMapsLink} target="_blank" rel="noopener noreferrer" className="ml-1 text-[#70C1E3] hover:underline">
                            Ver ubicación
                          </a>
                        )}
                      </div>
                    )}
                    {clinic.phone && (
                      <div className="text-xs mt-1" style={{ color: "#555" }}>
                        📞 {clinic.phone}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Appointment Types */}
          <div>
            <h3 className="text-lg font-semibold mb-3" style={{ color: "#1C1C1E" }}>
              Tipos de Cita ({details.appointmentTypes.length})
            </h3>
            {details.appointmentTypes.length === 0 ? (
              <p className="text-sm text-gray-500">No hay tipos de cita configurados</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {details.appointmentTypes.map((type) => (
                  <div
                    key={type._id}
                    className="rounded-lg border p-3 flex items-center gap-3"
                    style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}
                  >
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: type.color || "#6366F1" }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate" style={{ color: "#1C1C1E" }}>
                        {type.name}
                      </div>
                      {type.defaultDurationMinutes && (
                        <div className="text-xs" style={{ color: "#555" }}>
                          {type.defaultDurationMinutes} minutos
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Vacations */}
          {details.vacations.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold mb-3" style={{ color: "#1C1C1E" }}>
                Vacaciones ({details.vacations.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {details.vacations.map((vacation) => (
                  <div
                    key={vacation._id}
                    className="rounded-lg border p-3"
                    style={{ borderColor: "#E5E7EB", backgroundColor: "#FFF4E6" }}
                  >
                    <div className="font-medium text-sm" style={{ color: "#1C1C1E" }}>
                      {parseUTC(vacation.startDate).toLocaleDateString("es-ES")} - {parseUTC(vacation.endDate).toLocaleDateString("es-ES")}
                    </div>
                    {vacation.reason && (
                      <div className="text-xs mt-1" style={{ color: "#555" }}>
                        {vacation.reason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
