import React, { useEffect, useMemo, useState, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { fetchPatients } from "../../redux/slices/doctorSlice";
import api from "../../utils/axiosInstance";
import { useTranslation } from "../../hooks/useTranslation";
import Toast, { useToast } from "../../components/ui/Toast";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { CreateAppointmentFormModal } from "../../components/DoctorCalendar";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

export default function Patients() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const p = t.patientsPage || {};
  const { toast, showToast, hideToast } = useToast();
  const { patients, patientsLoading, patientsError } = useSelector((s) => s.doctor);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const isSecretary = userType === "secretary";
  const [searchQuery, setSearchQuery] = useState("");
  const [secretaryPatients, setSecretaryPatients] = useState([]);
  const [secretaryPatientsLoading, setSecretaryPatientsLoading] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState("ALL");
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [createAppointmentModalOpen, setCreateAppointmentModalOpen] = useState(false);
  const [createAppointmentPatient, setCreateAppointmentPatient] = useState(null);
  // Doctor-patient blocking (doctor only — secretaries can't block)
  const [blockedIds, setBlockedIds] = useState([]);
  const [blockConfirmPatient, setBlockConfirmPatient] = useState(null);
  const [blockBusy, setBlockBusy] = useState(false);

  const doctorsLoadedRef = useRef(false);
  const doctorsFetchingRef = useRef(false);
  const patientsLoadedRef = useRef(false);
  const patientsFetchingRef = useRef(false);
  const lastDoctorsHashRef = useRef("");

  // Fetch doctors for secretaries
  useEffect(() => {
    // Wait for userType to be determined
    if (!userType) return;
    
    if (!isSecretary || doctorsLoadedRef.current || doctorsFetchingRef.current) return;
    doctorsFetchingRef.current = true;
    api.get("/secretaries/me/doctors")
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
  }, [isSecretary, userType]);

  // Fetch patients
  useEffect(() => {
    // Wait for userType to be determined
    if (!userType) return;
    
    if (isSecretary) {
      // Only fetch if we have doctors and haven't already loaded for this set of doctors
      if (secretaryDoctors.length === 0 || patientsFetchingRef.current) return;
      
      // Create a hash of doctor IDs to detect changes
      const doctorsHash = secretaryDoctors.map(d => d._id).sort().join(",");
      if (lastDoctorsHashRef.current === doctorsHash && patientsLoadedRef.current) return;
      
      patientsFetchingRef.current = true;
      lastDoctorsHashRef.current = doctorsHash;
      setSecretaryPatientsLoading(true);
      
      Promise.all(
        (Array.isArray(secretaryDoctors) ? secretaryDoctors : []).map((doc) => {
          if (!doc || !doc._id) {
            console.warn("[Patients] Invalid doctor object:", doc);
            return Promise.resolve([]);
          }
          return api.get(`/doctors/${doc._id}/patients`, { params: { page: 1, limit: 100 } })
            .then(({ data }) => {
              const patientsList = data?.data?.patients || data?.patients || [];
              return Array.isArray(patientsList) 
                ? patientsList.map(p => ({ ...p, doctorId: doc._id, doctorName: doc?.fullName || doc?.name || "Doctor" })) 
                : [];
            })
            .catch((err) => {
              console.warn(`[Patients] Error fetching patients for doctor ${doc._id}:`, err?.response?.status || err?.message);
              return [];
            });
        })
      )
        .then((results) => {
          if (!Array.isArray(results)) {
            console.warn("[Patients] Results is not an array:", results);
            return [];
          }
          const allPatients = results.flat();
          // Deduplicate by patient ID
          const uniquePatients = Array.from(
            new Map(allPatients.filter(p => p && p._id).map(p => [p._id, p])).values()
          );
          setSecretaryPatients(uniquePatients);
          patientsLoadedRef.current = true;
        })
        .finally(() => {
          setSecretaryPatientsLoading(false);
          patientsFetchingRef.current = false;
        });
    } else {
      if (!patientsLoadedRef.current) {
        dispatch(fetchPatients());
        patientsLoadedRef.current = true;
      }
    }
  }, [dispatch, isSecretary, secretaryDoctors]);

  // Load the doctor's blocked-patients list (doctor only)
  useEffect(() => {
    if (!userType || isSecretary) return;
    api
      .get("/doctors/me/patients/blocked", { cache: false })
      .then(({ data }) => {
        const blocked = data?.data?.patients || [];
        setBlockedIds(blocked.map((b) => b._id));
      })
      .catch(() => setBlockedIds([]));
  }, [userType, isSecretary]);

  const handleBlock = async (patient) => {
    setBlockBusy(true);
    try {
      await api.post(`/doctors/me/patients/${patient._id}/block`);
      setBlockedIds((prev) => [...prev, patient._id]);
      showToast(p.blockSuccess || "Paciente bloqueado", "success");
    } catch (err) {
      showToast(getUserFacingErrorMessage(err, p.blockError || "No se pudo actualizar el bloqueo del paciente."), "error");
    } finally {
      setBlockBusy(false);
      setBlockConfirmPatient(null);
    }
  };

  const handleUnblock = async (patient) => {
    setBlockBusy(true);
    try {
      await api.delete(`/doctors/me/patients/${patient._id}/block`);
      setBlockedIds((prev) => prev.filter((id) => id !== patient._id));
      showToast(p.unblockSuccess || "Paciente desbloqueado", "success");
    } catch (err) {
      showToast(getUserFacingErrorMessage(err, p.blockError || "No se pudo actualizar el bloqueo del paciente."), "error");
    } finally {
      setBlockBusy(false);
    }
  };

  const allPatients = isSecretary ? secretaryPatients : patients;
  const isLoading = isSecretary ? secretaryPatientsLoading : patientsLoading;

  const filteredPatients = useMemo(() => {
    let filtered = allPatients;
    
    // Filter by selected doctor for secretaries
    if (isSecretary && selectedDoctor !== "ALL") {
      filtered = filtered.filter((p) => p.doctorId === selectedDoctor);
    }
    
    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(
        (p) =>
          p.fullName?.toLowerCase().includes(query) ||
          p.email?.toLowerCase().includes(query) ||
          p.documentId?.toLowerCase().includes(query) ||
          p.phone?.toLowerCase().includes(query) ||
          p.doctorName?.toLowerCase().includes(query)
      );
    }
    
    return filtered;
  }, [allPatients, searchQuery, isSecretary, selectedDoctor]);

  const handlePatientClick = (patientId) => {
    navigate(`/pacientes/${patientId}`);
  };


  return (
    <div className="h-full">
      <div className="mb-6">
        <h1 className="mb-2 text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {p.title}
        </h1>
        <p className="text-sm" style={{ color: "#555" }}>
          {isSecretary ? p.subtitleSecretary : p.subtitle}
        </p>
      </div>

      {/* Doctor filter for secretaries */}
      {isSecretary && secretaryDoctors.length > 0 && (
        <div className="mb-4">
          <label className="block text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>
            {p.filterByDoctor}
          </label>
          <select
            value={selectedDoctor}
            onChange={(e) => setSelectedDoctor(e.target.value)}
            className="w-full rounded-xl border bg-white px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
            style={{
              borderColor: "#CCCCCC",
              color: "#1C1C1E",
            }}
          >
            <option value="ALL">{p.allDoctors}</option>
            {secretaryDoctors.map((doc) => (
              <option key={doc._id} value={doc._id}>
                {doc.fullName || doc.name || doc._id}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mb-4">
        <input
          type="text"
          placeholder={p.searchPlaceholder}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-xl border bg-white px-4 py-3 text-sm outline-none placeholder:text-gray-400 focus:ring-2"
          style={{
            borderColor: "#CCCCCC",
            focusRingColor: "#70C1E3",
          }}
        />
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-blue-500"></div>
        </div>
      )}

      {patientsError && !isSecretary && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {patientsError}
        </div>
      )}

      {!isLoading && (
        <>
          {filteredPatients.length === 0 ? (
            <div className="rounded-2xl border bg-white/90 p-8 text-center shadow-sm">
              <p className="text-sm" style={{ color: "#555" }}>
                {searchQuery.trim() ? p.noPatientsSearch : p.noPatients}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredPatients.map((patient) => (
                <div
                  key={patient._id}
                  className="w-full rounded-xl border bg-white/90 p-4 shadow-sm transition-all hover:shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  style={{ borderColor: "#CCCCCC" }}
                >
                  <button
                    onClick={() => handlePatientClick(patient._id)}
                    className="flex-1 text-left min-w-0"
                  >
                    <h3 className="mb-1 text-base font-semibold flex items-center gap-2" style={{ color: "#1C1C1E" }}>
                      {patient.fullName || p.noName}
                      {!isSecretary && blockedIds.includes(patient._id) && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                          style={{ backgroundColor: "#FEE2E2", color: "#991B1B" }}
                        >
                          {p.blockedBadge || "Bloqueado"}
                        </span>
                      )}
                    </h3>
                    <div className="flex flex-wrap gap-3 text-xs" style={{ color: "#555" }}>
                      {patient.documentId && (
                        <span>{p.doc} {patient.documentId}</span>
                      )}
                      {patient.email && <span>{p.email} {patient.email}</span>}
                      {patient.phone && <span>{p.tel} {patient.phone}</span>}
                      {isSecretary && patient.doctorName && (
                        <span>{p.doctor} {patient.doctorName}</span>
                      )}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCreateAppointmentPatient(patient);
                        setCreateAppointmentModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5"
                      style={{ backgroundColor: "rgba(112, 193, 227, 0.25)", color: "#1C1C1E" }}
                      title={p.createAppointment || "Crear cita"}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      {p.createAppointment || "Cita"}
                    </button>
                    {!isSecretary && (
                      blockedIds.includes(patient._id) ? (
                        <button
                          type="button"
                          disabled={blockBusy}
                          onClick={(e) => { e.stopPropagation(); handleUnblock(patient); }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium"
                          style={{ backgroundColor: "#F3F4F6", color: "#374151" }}
                          title={p.unblockPatient || "Desbloquear"}
                        >
                          {p.unblockPatient || "Desbloquear"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={blockBusy}
                          onClick={(e) => { e.stopPropagation(); setBlockConfirmPatient(patient); }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium"
                          style={{ backgroundColor: "#FEE2E2", color: "#991B1B" }}
                          title={p.blockPatient || "Bloquear"}
                        >
                          {p.blockPatient || "Bloquear"}
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {createAppointmentModalOpen && createAppointmentPatient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setCreateAppointmentModalOpen(false);
            setCreateAppointmentPatient(null);
          }}
        >
          <div
            className="w-full max-w-2xl rounded-lg bg-white/95 px-8 py-12 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <CreateAppointmentFormModal
              patient={createAppointmentPatient}
              isSecretary={isSecretary}
              secretaryDoctors={secretaryDoctors}
              onSuccess={() => {
                showToast(p.appointmentCreated || "Cita creada", "success");
                setCreateAppointmentModalOpen(false);
                setCreateAppointmentPatient(null);
                // Clear appointments cache so Appointments/calendar refetch shows the new appointment
                api.clearCache?.("/doctors/me/appointments");
                api.clearCache?.("/secretaries/me/appointments");
              }}
              onClose={() => {
                setCreateAppointmentModalOpen(false);
                setCreateAppointmentPatient(null);
              }}
            />
          </div>
        </div>
      )}
      <ConfirmDialog
        open={!!blockConfirmPatient}
        onClose={() => setBlockConfirmPatient(null)}
        onConfirm={() => handleBlock(blockConfirmPatient)}
        title={p.blockConfirmTitle || "Bloquear paciente"}
        message={`${blockConfirmPatient?.fullName || ""} — ${p.blockConfirmMessage || "El paciente no podrá agendar citas ni iniciar conversaciones contigo. ¿Deseas continuar?"}`}
        confirmText={p.blockPatient || "Bloquear"}
      />
      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}

