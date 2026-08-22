// src/pages/Dashboard/SecretaryPatients.jsx
import React, { useEffect, useState, useRef, useMemo } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import api from "../../utils/axiosInstance";
import { getInitials } from "../../utils/helpers";
import { parseUTC } from "../../utils/dateUtils";
import Toast, { useToast } from "../../components/ui/Toast";
import { cachedApiCall, getCached } from "../../utils/apiCache";
import { useTranslation } from "../../hooks/useTranslation";

export default function SecretaryPatients() {
  const { t } = useTranslation();
  const { toast, showToast, hideToast } = useToast();
  const navigate = useNavigate();
  const authUser = useSelector((s) => s.auth.user);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const s = t.videoCalls?.scheduledVideoCalls || {};
  
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [secretaryPatients, setSecretaryPatients] = useState([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [patientDetails, setPatientDetails] = useState({}); // { patientId: { appointments, payments } }
  const [expandedPatients, setExpandedPatients] = useState({});

  const doctorsLoadedRef = useRef(false);
  const doctorsFetchingRef = useRef(false);
  const patientsLoadedRef = useRef(false);
  const patientsFetchingRef = useRef(false);
  const lastDoctorsHashRef = useRef("");

  // Fetch doctors (cached)
  useEffect(() => {
    if (userType !== "secretary" || doctorsLoadedRef.current || doctorsFetchingRef.current) return;
    
    // Check cache first
    const cached = getCached("/secretaries/me/doctors");
    if (cached) {
      const doctors = cached?.data?.doctors || cached?.doctors || cached?.data || cached || [];
      const doctorsList = Array.isArray(doctors) ? doctors : [];
      setSecretaryDoctors(doctorsList);
      doctorsLoadedRef.current = true;
      return;
    }
    
    doctorsFetchingRef.current = true;
    
    cachedApiCall(api, "get", "/secretaries/me/doctors")
      .then(({ data }) => {
        const doctors = data?.data?.doctors || data?.doctors || data?.data || data || [];
        const doctorsList = Array.isArray(doctors) ? doctors : [];
        setSecretaryDoctors(doctorsList);
        doctorsLoadedRef.current = true;
      })
      .catch(() => {
        setSecretaryDoctors([]);
        doctorsLoadedRef.current = true;
      })
      .finally(() => {
        doctorsFetchingRef.current = false;
      });
  }, [userType]);

  // Fetch patients from each linked doctor using /api/doctors/:doctorId/patients
  useEffect(() => {
    if (userType !== "secretary" || secretaryDoctors.length === 0 || patientsFetchingRef.current) return;
    
    // Avoid refetching if doctors set did not change and we already loaded patients
    const doctorsHash = secretaryDoctors.map(d => d._id).sort().join(",");
    if (lastDoctorsHashRef.current === doctorsHash && patientsLoadedRef.current) return;

    lastDoctorsHashRef.current = doctorsHash;
    patientsFetchingRef.current = true;
    setPatientsLoading(true);
    
    // Fetch patients from each linked doctor using cached API calls
    Promise.all(
      secretaryDoctors.map((doc) => {
        const endpoint = `/doctors/${doc._id}/patients`;
        const params = { page: 1, limit: 100 };
        
        // Check cache first
        const cached = getCached(endpoint, params);
        if (cached) {
          const patientsList = cached?.data?.patients || cached?.patients || [];
          return Promise.resolve(Array.isArray(patientsList) 
            ? patientsList.map(p => ({ 
                ...p, 
                doctorId: doc._id, 
                doctorName: doc.fullName || doc.name 
              })) 
            : []);
        }
        
        // Fetch from API with caching
        return cachedApiCall(api, "get", endpoint, params)
          .then(({ data }) => {
            const patientsList = data?.data?.patients || data?.patients || [];
            return Array.isArray(patientsList) 
              ? patientsList.map(p => ({ 
                  ...p, 
                  doctorId: doc._id, 
                  doctorName: doc.fullName || doc.name 
                })) 
              : [];
          })
          .catch((err) => {
            // Don't log 429 errors, just return empty array
            if (err?.response?.status !== 429) {
              console.warn(`[SecretaryPatients] Error fetching patients for doctor ${doc._id}:`, err?.response?.data?.message || err.message);
            }
            return [];
          });
      })
    )
      .then((results) => {
        const allPatients = results.flat();
        // Deduplicate by patient ID (a patient might be linked to multiple doctors)
        const uniquePatients = Array.from(
          new Map(allPatients.map(p => [p._id, p])).values()
        );
        setSecretaryPatients(uniquePatients);
        patientsLoadedRef.current = true;
      })
      .catch((err) => {
        // Don't show error toast on 429 - just use empty array
        if (err?.response?.status !== 429) {
          const errorMsg = err?.response?.data?.message || err.message || "Error al cargar pacientes";
          showToast(errorMsg, "error");
        }
        setSecretaryPatients([]);
        patientsLoadedRef.current = true;
      })
      .finally(() => {
        setPatientsLoading(false);
        patientsFetchingRef.current = false;
      });
  }, [secretaryDoctors, userType]);

  // Fetch patient details when expanded (cached)
  const fetchPatientDetails = async (patientId) => {
    if (patientDetails[patientId]) return;
    
    try {
      // Fetch appointments for this patient from secretary appointments endpoint (cached)
      const fromDate = new Date();
      fromDate.setFullYear(fromDate.getFullYear() - 1); // Last year
      const toDate = new Date();
      toDate.setFullYear(toDate.getFullYear() + 1); // Next year
      
      const params = {
        startDate: fromDate.toISOString(),
        endDate: toDate.toISOString(),
      };
      
      // Check cache first
      const cached = getCached("/secretaries/me/appointments", params);
      let appointments;
      
      if (cached) {
        appointments = cached?.data?.appointments || cached?.appointments || [];
      } else {
        const { data } = await cachedApiCall(api, "get", "/secretaries/me/appointments", params);
        appointments = data?.data?.appointments || data?.appointments || [];
      }
      
      const allAppointments = Array.isArray(appointments) 
        ? appointments.filter(a => 
            a.patient?._id === patientId || 
            a.patientId === patientId ||
            a.guestPatient?._id === patientId
          )
        : [];

      // Calculate missing payments (appointments without payment or with pending payment)
      const missingPayments = allAppointments.filter(apt => {
        const status = apt.status?.toLowerCase();
        return (
          (status === "completed" || status === "confirmed") &&
          (!apt.paymentStatus || apt.paymentStatus === "pending" || apt.paymentStatus === "unpaid")
        );
      });

      setPatientDetails(prev => ({
        ...prev,
        [patientId]: {
          appointments: allAppointments,
          missingPayments: missingPayments,
          totalAppointments: allAppointments.length,
          completedAppointments: allAppointments.filter(a => a.status?.toLowerCase() === "completed").length,
        }
      }));
    } catch (err) {
      console.error("Error fetching patient details:", err);
      // Set empty details on error
      setPatientDetails(prev => ({
        ...prev,
        [patientId]: {
          appointments: [],
          missingPayments: [],
          totalAppointments: 0,
          completedAppointments: 0,
        }
      }));
    }
  };

  const handleTogglePatient = (patientId) => {
    const isExpanded = expandedPatients[patientId] || false;
    setExpandedPatients({ ...expandedPatients, [patientId]: !isExpanded });
    
    if (!isExpanded) {
      fetchPatientDetails(patientId);
    }
  };

  const filteredPatients = useMemo(() => {
    let filtered = secretaryPatients;
    
    if (selectedDoctor !== "ALL") {
      filtered = filtered.filter(p => p.doctorId === selectedDoctor);
    }
    
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(p =>
        p.fullName?.toLowerCase().includes(query) ||
        p.email?.toLowerCase().includes(query) ||
        p.documentId?.toLowerCase().includes(query) ||
        p.phone?.toLowerCase().includes(query)
      );
    }
    
    return filtered;
  }, [secretaryPatients, selectedDoctor, searchQuery]);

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
          Pacientes
        </h1>
        <p className="text-sm" style={{ color: "#555" }}>
          Información completa de pacientes y métodos de pago
        </p>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        {secretaryDoctors.length > 0 && (
          <div>
            <label className="block text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>
              Filtrar por doctor
            </label>
            <select
              value={selectedDoctor}
              onChange={(e) => setSelectedDoctor(e.target.value)}
              className="w-full rounded-xl border bg-white px-4 py-3 text-sm outline-none"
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
          <input
            type="text"
            placeholder="Buscar por nombre, email, documento o teléfono..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border bg-white px-4 py-3 text-sm outline-none placeholder:text-gray-400"
            style={{
              borderColor: "#CCCCCC",
              color: "#1C1C1E",
            }}
          />
        </div>
      </div>

      {/* Loading */}
      {patientsLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-sm" style={{ color: "#555" }}>
            Cargando pacientes...
          </div>
        </div>
      ) : filteredPatients.length === 0 ? (
        <div className="rounded-2xl bg-white/90 p-6 shadow-sm text-center">
          <p className="text-sm mb-2" style={{ color: "#555" }}>
            {searchQuery.trim() ? "No se encontraron pacientes con ese criterio de búsqueda" : "No hay pacientes"}
          </p>
          {!searchQuery.trim() && (
            <p className="text-xs" style={{ color: "#888" }}>
              Los pacientes aparecerán aquí cuando se creen citas para los doctores asociados.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPatients.map((patient) => {
            const patientId = patient._id;
            const patientName = patient.fullName || "Sin nombre";
            const initials = getInitials(patientName);
            const isExpanded = expandedPatients[patientId] || false;
            const details = patientDetails[patientId] || null;

            return (
              <div
                key={patientId}
                className="rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm border"
                style={{ borderColor: "#E5E7EB" }}
              >
                {/* Patient Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center font-bold text-white flex-shrink-0"
                      style={{ backgroundColor: "#6366F1" }}
                    >
                      <span className="text-sm sm:text-lg">{initials}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg sm:text-xl font-semibold truncate" style={{ color: "#1C1C1E" }}>
                        {patientName}
                      </h3>
                      <div className="flex flex-wrap gap-3 text-xs sm:text-sm mt-1" style={{ color: "#555" }}>
                        {patient.documentId && <span>Doc: {patient.documentId}</span>}
                        {patient.email && <span>Email: {patient.email}</span>}
                        {patient.phone && <span>Tel: {patient.phone}</span>}
                        {patient.doctorName && <span>Doctor: {patient.doctorName}</span>}
                      </div>
                      {patient.profile?.address && (
                        <div className="text-xs mt-1" style={{ color: "#555" }}>
                          📍 {patient.profile.address.street}, {patient.profile.address.city}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {details && details.missingPayments && details.missingPayments.length > 0 && (
                      <div className="px-3 py-1 rounded-full bg-red-100 text-xs font-semibold" style={{ color: "#991b1b" }}>
                        {details.missingPayments.length} pago(s) pendiente(s)
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTogglePatient(patientId)}
                      className="rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: isExpanded ? "#70C1E3" : "rgba(112, 193, 227, 0.1)",
                        color: "#1C1C1E",
                      }}
                    >
                      {isExpanded ? "Ocultar" : "Ver detalles"}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/pacientes-secretaria/${patientId}/citas`)}
                      className="rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: "#70C1E3",
                        color: "#1C1C1E",
                      }}
                    >
                      Ver historial de citas
                    </button>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t space-y-6" style={{ borderColor: "#E5E7EB" }}>
                    {details ? (
                      <>
                        {/* Payment Methods */}
                        <div>
                          <h4 className="text-sm font-semibold mb-3" style={{ color: "#1C1C1E" }}>
                            Métodos de Pago Registrados
                          </h4>
                          {patient.paymentMethods && patient.paymentMethods.length > 0 ? (
                            <div className="space-y-2">
                              {patient.paymentMethods.map((method, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-lg border px-3 py-2"
                                  style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}
                                >
                                  <div className="font-medium text-sm" style={{ color: "#1C1C1E" }}>
                                    {method.type || "Método de pago"}
                                  </div>
                                  {method.last4 && (
                                    <div className="text-xs mt-1" style={{ color: "#555" }}>
                                      Terminado en: {method.last4}
                                    </div>
                                  )}
                                  {method.isDefault && (
                                    <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 mt-1 inline-block" style={{ color: "#1C1C1E" }}>
                                      Predeterminado
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-gray-500">No hay métodos de pago registrados</p>
                          )}
                        </div>

                        {/* Missing Payments */}
                        {details.missingPayments && details.missingPayments.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold mb-3" style={{ color: "#DC2626" }}>
                              Pagos Pendientes ({details.missingPayments.length})
                            </h4>
                            <div className="space-y-2">
                              {details.missingPayments.map((apt) => (
                                <div
                                  key={apt._id}
                                  className="rounded-lg border px-3 py-2"
                                  style={{ borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" }}
                                >
                                  <div className="font-medium text-sm" style={{ color: "#1C1C1E" }}>
                                    {parseUTC(apt.start || apt.startTime).toLocaleDateString("es-ES")} - {apt.doctorName}
                                  </div>
                                  <div className="text-xs mt-1" style={{ color: "#555" }}>
                                    Tipo: {apt.appointmentType?.name || "Cita"}
                                    {apt.appointmentType?.fee != null && apt.appointmentType?.fee !== "" && ` • Monto: $${apt.appointmentType.fee}`}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Appointments Summary */}
                        <div>
                          <h4 className="text-sm font-semibold mb-3" style={{ color: "#1C1C1E" }}>
                            Resumen de Citas
                          </h4>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="rounded-lg border px-3 py-2 text-center" style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}>
                              <div className="text-lg font-bold" style={{ color: "#1C1C1E" }}>
                                {details.totalAppointments}
                              </div>
                              <div className="text-xs" style={{ color: "#555" }}>
                                Total
                              </div>
                            </div>
                            <div className="rounded-lg border px-3 py-2 text-center" style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}>
                              <div className="text-lg font-bold" style={{ color: "#1C1C1E" }}>
                                {details.completedAppointments}
                              </div>
                              <div className="text-xs" style={{ color: "#555" }}>
                                Completadas
                              </div>
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-4">
                        <div className="text-sm" style={{ color: "#555" }}>
                          Cargando detalles...
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
