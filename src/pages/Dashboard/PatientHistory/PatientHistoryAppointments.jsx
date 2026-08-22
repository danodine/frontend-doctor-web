import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import api from '../../../utils/axiosInstance';
import { parseUTC } from '../../../utils/dateUtils';
import { getAppointmentStatusStyle } from '../../../constants/config';

export default function PatientHistoryAppointments({ patientId, showToast, t, onAppointmentsLoaded }) {
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(false);
  const appointmentsLoadingRef = useRef(false);
  const appointmentsLoadedRef = useRef(false);
  const lastPatientIdRef = useRef(null);

  const loadAppointments = useCallback(async () => {
    if (!patientId) return;
    if (appointmentsLoadingRef.current || (appointmentsLoadedRef.current && lastPatientIdRef.current === patientId)) {
      return;
    }
    appointmentsLoadingRef.current = true;
    lastPatientIdRef.current = patientId;
    try {
      setAppointmentsLoading(true);
      const fromDate = new Date();
      fromDate.setFullYear(fromDate.getFullYear() - 1);
      const toDate = new Date();
      toDate.setFullYear(toDate.getFullYear() + 1);
      const { data } = await api.get('/doctors/me/appointments', {
        params: {
          patient: patientId,
          startDate: fromDate.toISOString(),
          endDate: toDate.toISOString(),
        },
      });
      const allAppointments = data?.data?.appointments || data?.appointments || data?.data || data || [];
      const appointmentsList = Array.isArray(allAppointments) ? allAppointments : [];
      appointmentsList.sort((a, b) => {
        const dateA = parseUTC(a.start || a.startTime || a.startAt || 0);
        const dateB = parseUTC(b.start || b.startTime || b.startAt || 0);
        return dateB - dateA;
      });
      setAppointments(appointmentsList);
      appointmentsLoadedRef.current = true;
      onAppointmentsLoaded?.(appointmentsList.length);
    } catch (error) {
      console.error('Error loading appointments:', error);
      if (error?.response?.status !== 429) {
        showToast(error?.response?.data?.message || error?.message || 'Error al cargar las citas', 'error');
      }
      setAppointments([]);
      appointmentsLoadedRef.current = false;
      onAppointmentsLoaded?.(0);
    } finally {
      setAppointmentsLoading(false);
      appointmentsLoadingRef.current = false;
    }
  }, [patientId, showToast, onAppointmentsLoaded]);

  useEffect(() => {
    if (lastPatientIdRef.current !== patientId) {
      appointmentsLoadedRef.current = false;
      appointmentsLoadingRef.current = false;
    }
    if (patientId) loadAppointments();
  }, [patientId, loadAppointments]);

  const { pastAppointments, upcomingAppointments } = useMemo(() => {
    const now = new Date();
    const past = [];
    const upcoming = [];
    appointments.forEach((apt) => {
      const aptDate = parseUTC(apt.start || apt.startTime || apt.startAt || 0);
      if (aptDate < now) past.push(apt);
      else upcoming.push(apt);
    });
    return { pastAppointments: past, upcomingAppointments: upcoming };
  }, [appointments]);

  if (appointmentsLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm" style={{ color: '#555' }}>Cargando citas...</div>
      </div>
    );
  }

  if (appointments.length === 0) {
    return (
      <div className="rounded-xl border bg-white/90 p-8 text-center" style={{ borderColor: '#E5E7EB' }}>
        <p className="text-sm" style={{ color: '#555' }}>No hay citas registradas para este paciente</p>
      </div>
    );
  }

  const aptCard = (apt, opacity = false) => {
    const aptDate = parseUTC(apt.start || apt.startTime || apt.startAt || 0);
    // Standardized status colors from the central platform config (S21/S22).
    const statusInfo = getAppointmentStatusStyle(apt.status, { rescheduled: !!apt.rescheduledAt });
    const statusStyle = { backgroundColor: statusInfo.bgColor, color: statusInfo.color };
    return (
      <div
        key={apt._id}
        className={`rounded-xl border bg-white/90 p-4 shadow-sm transition-all ${opacity ? 'opacity-75 hover:opacity-100' : 'hover:shadow-md'}`}
        style={{ borderColor: '#E5E7EB' }}
      >
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <h3 className="font-semibold mb-2" style={{ color: '#1C1C1E' }}>
              {apt.appointmentType?.name || 'Consulta'}
            </h3>
            <div className="flex flex-wrap gap-3 text-sm" style={{ color: '#555' }}>
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                {format(aptDate, "dd 'de' MMMM 'de' yyyy", { locale: es })}
              </span>
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {format(aptDate, 'HH:mm', { locale: es })}
              </span>
              {apt.clinic?.name && (
                <span className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  </svg>
                  {apt.clinic.name}
                </span>
              )}
            </div>
          </div>
          {apt.status && (
            <span className="px-3 py-1 rounded-full text-xs font-medium" style={statusStyle}>
              {statusInfo.label}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {upcomingAppointments.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-4" style={{ color: '#1C1C1E' }}>
            Próximas Citas ({upcomingAppointments.length})
          </h2>
          <div className="space-y-3">
            {upcomingAppointments.map((apt) => aptCard(apt))}
          </div>
        </div>
      )}
      {pastAppointments.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-4" style={{ color: '#1C1C1E' }}>
            Citas Anteriores ({pastAppointments.length})
          </h2>
          <div className="space-y-3">
            {pastAppointments.slice(0, 10).map((apt) => aptCard(apt, true))}
          </div>
          {pastAppointments.length > 10 && (
            <p className="text-sm mt-4 text-center" style={{ color: '#9CA3AF' }}>
              Mostrando las 10 más recientes de {pastAppointments.length} citas
            </p>
          )}
        </div>
      )}
    </div>
  );
}
