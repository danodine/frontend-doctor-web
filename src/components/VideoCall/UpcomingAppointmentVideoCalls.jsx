// src/components/VideoCall/UpcomingAppointmentVideoCalls.jsx
// Lists upcoming appointments booked as video calls, with a join button for each.
// Distinct from ScheduledVideoCallsSection, which tracks ad-hoc (non-appointment) video calls.

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import api from "../../utils/axiosInstance";
import { parseUTC } from "../../utils/dateUtils";
import VideoCallButton from "./VideoCallButton";

const CANCELLED_STATUSES = [
  "completed",
  "cancelled_by_patient",
  "cancelled_by_doctor",
  "cancelled_by_secretary",
  "cancelled_by_clinic",
  "no_show",
];

function formatDateTime(isoString) {
  if (!isoString) return "—";
  try {
    return parseUTC(isoString).toLocaleString(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return isoString;
  }
}

function getPatientLabel(appointment) {
  if (appointment?.patient) {
    return appointment.patient.fullName || appointment.patient.email || "—";
  }
  if (appointment?.guestPatient) {
    return appointment.guestPatient.fullName || appointment.guestPatient.email || "—";
  }
  return "—";
}

export default function UpcomingAppointmentVideoCalls({ refreshTrigger }) {
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const isSecretary = userType === "secretary";
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const endpoint = isSecretary ? "/secretaries/me/appointments" : "/doctors/me/appointments";
    setLoading(true);
    setError(null);
    api
      .get(endpoint)
      .then(({ data }) => {
        const list = data?.data?.appointments || data?.appointments || data?.data || [];
        const all = Array.isArray(list) ? list : [];
        const now = new Date();
        const upcoming = all
          .filter((a) => a.isOnline && !CANCELLED_STATUSES.includes(a.status))
          .filter((a) => a.end && parseUTC(a.end) >= now)
          .sort((a, b) => parseUTC(a.start) - parseUTC(b.start));
        setAppointments(upcoming);
      })
      .catch(() => setError("No se pudieron cargar las próximas video llamadas."))
      .finally(() => setLoading(false));
  }, [isSecretary, refreshTrigger]);

  if (loading) return null;
  if (error) {
    return (
      <div className="rounded-2xl bg-white/90 p-6 shadow-md">
        <p className="text-sm" style={{ color: "#991b1b" }}>{error}</p>
      </div>
    );
  }
  if (appointments.length === 0) return null;

  return (
    <div className="rounded-2xl bg-white/90 p-6 shadow-md">
      <h2 className="text-lg font-semibold mb-4" style={{ color: "#1C1C1E" }}>
        Próximas citas por video llamada
      </h2>
      <div className="space-y-3">
        {appointments.map((appt) => (
          <div
            key={appt._id}
            className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
            style={{ borderColor: "#E5E7EB" }}
          >
            <div className="min-w-0">
              <div className="font-medium truncate" style={{ color: "#1C1C1E" }}>
                {getPatientLabel(appt)}
              </div>
              <div className="text-sm" style={{ color: "#555" }}>
                {appt.appointmentType?.name || "Cita"} · {formatDateTime(appt.start)}
              </div>
            </div>
            <VideoCallButton appointment={appt} size="sm" />
          </div>
        ))}
      </div>
    </div>
  );
}
