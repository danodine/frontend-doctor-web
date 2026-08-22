// src/pages/Dashboard/PatientAppointmentHistory.jsx
import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import api from "../../utils/axiosInstance";
import { parseUTC } from "../../utils/dateUtils";
import Toast, { useToast } from "../../components/ui/Toast";
import { getInitials } from "../../utils/helpers";
import { cachedApiCall, getCached, setCached } from "../../utils/apiCache";
import { getAppointmentStatusStyle } from "../../constants/config";

export default function PatientAppointmentHistory() {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const { toast, showToast, hideToast } = useToast();
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [patientInfo, setPatientInfo] = useState(null);
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("all");

  const appointmentsLoadedRef = useRef(false);
  const appointmentsFetchingRef = useRef(false);
  const lastPatientIdRef = useRef(null);

  // Fetch doctors (cached)
  useEffect(() => {
    if (userType !== "secretary") return;
    
    const cachedDoctors = getCached("/secretaries/me/doctors");
    if (cachedDoctors) {
      const doctors = cachedDoctors?.data?.doctors || cachedDoctors?.doctors || cachedDoctors?.data || cachedDoctors || [];
      setSecretaryDoctors(Array.isArray(doctors) ? doctors : []);
      return;
    }
    
    cachedApiCall(api, "get", "/secretaries/me/doctors")
      .then(({ data }) => {
        const doctors = data?.data?.doctors || data?.doctors || data?.data || data || [];
        setSecretaryDoctors(Array.isArray(doctors) ? doctors : []);
      })
      .catch(() => {
        setSecretaryDoctors([]);
      });
  }, [userType]);

  // Fetch appointments (cached, only once per patientId)
  useEffect(() => {
    if (userType !== "secretary" || !patientId) return;
    
    // Prevent refetching if already loaded for this patient
    if (appointmentsLoadedRef.current && lastPatientIdRef.current === patientId) {
      return;
    }
    
    // Prevent concurrent fetches
    if (appointmentsFetchingRef.current) {
      return;
    }
    
    appointmentsFetchingRef.current = true;
    setLoading(true);
    lastPatientIdRef.current = patientId;

    const fromDate = new Date();
    fromDate.setFullYear(fromDate.getFullYear() - 2); // Last 2 years
    const toDate = new Date();
    toDate.setFullYear(toDate.getFullYear() + 1); // Next year

    const params = {
      startDate: fromDate.toISOString(),
      endDate: toDate.toISOString(),
    };

    // Check cache first
    const cached = getCached("/secretaries/me/appointments", params);
    if (cached) {
      const allAppointments = cached?.data?.appointments || cached?.appointments || [];
      const appointmentsList = Array.isArray(allAppointments) ? allAppointments : [];
      
      // Filter by patient
      const patientAppointments = appointmentsList.filter(apt => 
        apt.patient?._id === patientId || 
        apt.patientId === patientId ||
        apt.guestPatient?._id === patientId
      );

      // Extract patient info from first appointment
      if (patientAppointments.length > 0) {
        const firstApt = patientAppointments[0];
        const patient = firstApt.patient || firstApt.guestPatient;
        if (patient) {
          setPatientInfo({
            _id: patient._id || patientId,
            fullName: patient.fullName || patient.name,
            email: patient.email,
            phone: patient.phone,
            documentId: patient.documentId,
          });
        }
      }

      setAppointments(patientAppointments);
      appointmentsLoadedRef.current = true;
      setLoading(false);
      appointmentsFetchingRef.current = false;
      return;
    }

    // Fetch from API
    cachedApiCall(api, "get", "/secretaries/me/appointments", params)
      .then(({ data }) => {
        const allAppointments = data?.data?.appointments || data?.appointments || [];
        const appointmentsList = Array.isArray(allAppointments) ? allAppointments : [];
        
        // Filter by patient
        const patientAppointments = appointmentsList.filter(apt => 
          apt.patient?._id === patientId || 
          apt.patientId === patientId ||
          apt.guestPatient?._id === patientId
        );

        // Extract patient info from first appointment
        if (patientAppointments.length > 0) {
          const firstApt = patientAppointments[0];
          const patient = firstApt.patient || firstApt.guestPatient;
          if (patient) {
            setPatientInfo({
              _id: patient._id || patientId,
              fullName: patient.fullName || patient.name,
              email: patient.email,
              phone: patient.phone,
              documentId: patient.documentId,
            });
          }
        }

        setAppointments(patientAppointments);
        appointmentsLoadedRef.current = true;
      })
      .catch((err) => {
        // Don't show error toast on 429 - just use empty array
        if (err?.response?.status !== 429) {
          showToast("Error al cargar citas: " + (err?.response?.data?.message || err.message), "error");
        }
        setAppointments([]);
        appointmentsLoadedRef.current = true;
      })
      .finally(() => {
        setLoading(false);
        appointmentsFetchingRef.current = false;
      });
  }, [patientId, userType]);

  // Standardized status colors from the central platform config (S21/S22).
  const getStatusConfig = (appt) =>
    getAppointmentStatusStyle(appt?.status, { rescheduled: !!appt?.rescheduledAt });

  const filteredAppointments = appointments.filter(apt => {
    if (selectedDoctor !== "ALL" && apt.doctor?._id !== selectedDoctor && apt.doctorId !== selectedDoctor) {
      return false;
    }
    if (statusFilter !== "all") {
      const status = apt.status?.toLowerCase() || "";
      if (statusFilter === "completed" && status !== "completed" && status !== "completed_by_doctor") return false;
      if (statusFilter === "cancelled" && !status.includes("cancelled")) return false;
      if (statusFilter === "pending" && status !== "pending" && status !== "confirmed" && status !== "scheduled") return false;
    }
    return true;
  });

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
        <div className="flex items-center justify-between mb-4">
          <div>
            <button
              onClick={() => navigate("/pacientes-secretaria")}
              className="text-sm mb-2 hover:underline"
              style={{ color: "#70C1E3" }}
            >
              ← Volver a pacientes
            </button>
            <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "#1C1C1E" }}>
              Historial de Citas
            </h1>
            {patientInfo && (
              <p className="text-sm mt-1" style={{ color: "#555" }}>
                {patientInfo.fullName}
              </p>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {secretaryDoctors.length > 0 && (
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: "#1C1C1E" }}>
                Filtrar por doctor
              </label>
              <select
                value={selectedDoctor}
                onChange={(e) => setSelectedDoctor(e.target.value)}
                className="w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none"
                style={{
                  borderColor: "#CCCCCC",
                  color: "#1C1C1E",
                }}
              >
                <option value="ALL">Todos los doctores</option>
                {secretaryDoctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.fullName || doc.name || doc._id}
                  </option>
                ))}
              </select>
            </div>
          )}
          
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: "#1C1C1E" }}>
              Filtrar por estado
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none"
              style={{
                borderColor: "#CCCCCC",
                color: "#1C1C1E",
              }}
            >
              <option value="all">Todos los estados</option>
              <option value="pending">Pendiente/Confirmada</option>
              <option value="completed">Completada</option>
              <option value="cancelled">Cancelada</option>
            </select>
          </div>
        </div>
      </div>

      {/* Appointments List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-sm" style={{ color: "#555" }}>
            Cargando citas...
          </div>
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="rounded-2xl bg-white/90 p-6 shadow-sm text-center">
          <p className="text-sm" style={{ color: "#555" }}>
            No se encontraron citas para este paciente
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAppointments
            .sort((a, b) => {
              const dateA = parseUTC(a.start || a.startTime || a.date);
              const dateB = parseUTC(b.start || b.startTime || b.date);
              return dateB - dateA; // Most recent first
            })
            .map((apt) => {
              const startDate = apt.start || apt.startTime || apt.date;
              const endDate = apt.end || apt.endTime;
              const statusConfig = getStatusConfig(apt);
              const doctorName = apt.doctor?.fullName || apt.doctorName || "Doctor";
              const clinicName = apt.clinic?.name || "Clínica";
              
              return (
                <div
                  key={apt._id}
                  className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm border"
                  style={{ borderColor: "#E5E7EB" }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                          {apt.appointmentType?.name || "Cita"}
                        </h3>
                        <span
                          className="px-3 py-1 rounded-full text-xs font-semibold"
                          style={{
                            backgroundColor: statusConfig.bgColor,
                            color: statusConfig.color,
                          }}
                        >
                          {statusConfig.label}
                        </span>
                      </div>
                      
                      <div className="space-y-1 text-sm" style={{ color: "#555" }}>
                        <div className="flex items-center gap-2">
                          <span>📅</span>
                          <span>
                            {startDate ? format(parseUTC(startDate), "EEEE, d 'de' MMMM 'de' yyyy 'a las' HH:mm", { locale: es }) : "Fecha no disponible"}
                          </span>
                        </div>
                        {endDate && (
                          <div className="flex items-center gap-2">
                            <span>⏰</span>
                            <span>
                              Duración: {Math.round((parseUTC(endDate) - parseUTC(startDate)) / 60000)} minutos
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <span>👨‍⚕️</span>
                          <span>Doctor: {doctorName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span>🏥</span>
                          <span>Clínica: {clinicName}</span>
                        </div>
                        {apt.locationId && (
                          <div className="flex items-center gap-2">
                            <span>📍</span>
                            <span>Ubicación: {apt.locationId}</span>
                          </div>
                        )}
                        {apt.appointmentType?.fee != null && apt.appointmentType?.fee !== "" && (
                          <div className="flex items-center gap-2">
                            <span>💰</span>
                            <span>Monto: ${apt.appointmentType.fee}</span>
                          </div>
                        )}
                        {apt.paymentStatus && (
                          <div className="flex items-center gap-2">
                            <span>💳</span>
                            <span>
                              Pago: {apt.paymentStatus === "paid" ? "Pagado" : apt.paymentStatus === "pending" ? "Pendiente" : "No pagado"}
                            </span>
                          </div>
                        )}
                        {apt.notes && (
                          <div className="mt-2 p-2 rounded-lg bg-gray-50">
                            <span className="text-xs font-semibold" style={{ color: "#1C1C1E" }}>Notas: </span>
                            <span className="text-xs" style={{ color: "#555" }}>{apt.notes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
