// src/components/VideoCall/ScheduleVideoCallModal.jsx
// Modal for doctors and secretaries to schedule a video call with a patient or guest patient

import React, { useState, useEffect } from "react";
import { createScheduledVideoCall, updateScheduledVideoCall } from "../../services/videoCall/scheduledVideoCallService";
import { useTranslation } from "../../hooks/useTranslation";
import { parseUTC } from "../../utils/dateUtils";
import { isValidEmail, getUserFacingErrorMessage } from "../../utils/errorMessages";

function toISO(dateTimeLocal) {
  if (!dateTimeLocal) return "";
  try {
    return new Date(dateTimeLocal).toISOString();
  } catch {
    return "";
  }
}

function fromISO(iso) {
  if (!iso) return "";
  try {
    const d = parseUTC(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const h = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${day}T${h}:${min}`;
  } catch {
    return "";
  }
}

const defaultStart = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() + 30);
  d.setSeconds(0, 0);
  return fromISO(d.toISOString());
};
const defaultEnd = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() + 90);
  d.setSeconds(0, 0);
  return fromISO(d.toISOString());
};

export default function ScheduleVideoCallModal({
  open,
  onClose,
  onSuccess,
  isSecretary,
  initialPatientId,
  initialDoctorId,
  initialCall, // when set, modal is in edit mode (only date/time, title, notes)
  patients = [],
  guestPatients = [],
  doctors = [],
}) {
  const { t } = useTranslation();
  const s = t.videoCalls?.scheduledVideoCalls || {};
  const [doctorId, setDoctorId] = useState(initialDoctorId || "");
  const [participantType, setParticipantType] = useState("patient");
  const [patientId, setPatientId] = useState(initialPatientId || "");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [scheduledStart, setScheduledStart] = useState(defaultStart());
  const [scheduledEnd, setScheduledEnd] = useState(defaultEnd());
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const isEditMode = !!initialCall;
  const lockedPatient = !!initialPatientId || isEditMode;

  useEffect(() => {
    if (initialPatientId) setPatientId(initialPatientId);
  }, [initialPatientId]);
  useEffect(() => {
    if (initialDoctorId) setDoctorId(initialDoctorId);
  }, [initialDoctorId]);
  useEffect(() => {
    if (!open) return;
    if (initialCall) {
      setScheduledStart(fromISO(initialCall.scheduledStart) || defaultStart());
      setScheduledEnd(fromISO(initialCall.scheduledEnd) || defaultEnd());
      setTitle(initialCall.title || "");
      setNotes(initialCall.notes || "");
      if (initialCall.patient) setPatientId(initialCall.patient._id || initialCall.patient);
      if (initialCall.doctor) setDoctorId(initialCall.doctor._id || initialCall.doctor);
      if (initialCall.guestPatient) {
        setParticipantType("guest");
        const g = initialCall.guestPatient;
        setGuestName(g.fullName || g.name || "");
        setGuestPhone(g.phone || "");
        setGuestEmail(g.email || "");
      }
    } else {
      setScheduledStart(defaultStart());
      setScheduledEnd(defaultEnd());
      setTitle("");
      setNotes("");
      setParticipantType("patient");
      setPatientId(initialPatientId || "");
      setGuestName("");
      setGuestPhone("");
      setGuestEmail("");
    }
  }, [open, initialCall, initialPatientId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const startISO = toISO(scheduledStart);
    const endISO = toISO(scheduledEnd);
    if (!startISO || !endISO) {
      setError(s.invalidDateTime || "Invalid date/time");
      return;
    }
    if (new Date(endISO) <= new Date(startISO)) {
      setError(s.endAfterStart || "End must be after start");
      return;
    }
    const payload = {
      scheduledStart: startISO,
      scheduledEnd: endISO,
      title: title.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    if (participantType === "patient" && patientId) {
      payload.patient = patientId;
    } else if (participantType === "guest") {
      const name = guestName.trim();
      const phone = guestPhone.trim();
      if (!name || !phone) {
        setError(s.guestNamePhoneRequired || "Name and phone required for guest");
        return;
      }
      const email = guestEmail.trim();
      if (email && !isValidEmail(email)) {
        setError(s.invalidGuestEmail || "Invalid email format");
        return;
      }
      const guest = { fullName: name, phone };
      if (email) guest.email = email;
      payload.guestPatient = guest;
    } else {
      setError(s.selectPatient || "Select a patient or guest patient");
      return;
    }
    if (isSecretary) {
      if (!doctorId) {
        setError(s.selectDoctor || "Select a doctor");
        return;
      }
      payload.doctor = doctorId;
    }
    setSubmitting(true);
    try {
      if (isEditMode && initialCall?._id) {
        await updateScheduledVideoCall(initialCall._id, {
          scheduledStart: payload.scheduledStart,
          scheduledEnd: payload.scheduledEnd,
          title: payload.title,
          notes: payload.notes,
        });
      } else {
        await createScheduledVideoCall(payload);
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(getUserFacingErrorMessage(err, (isEditMode ? s.errorUpdating : s.errorScheduling) || "Error"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={onClose}>
      <div
        className="rounded-2xl bg-white shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6">
          <h2 className="text-xl font-semibold mb-4" style={{ color: "#1C1C1E" }}>
            {isEditMode ? (s.editVideoCall || "Edit video call") : (s.scheduleVideoCall || "Schedule video call")}
          </h2>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {isSecretary && doctors.length > 0 && (
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                  {s.doctorLabel} *
                </label>
                <select
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  required
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: "#CCCCCC" }}
                >
                  <option value="">{s.selectDoctor || "Select doctor"}</option>
                  {doctors.map((doc) => (
                    <option key={doc._id} value={doc._id}>
                      {doc.fullName || doc.name || doc._id}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!lockedPatient && (
              <>
                <div className="flex gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="participantType"
                      checked={participantType === "patient"}
                      onChange={() => setParticipantType("patient")}
                    />
                    <span style={{ color: "#1C1C1E" }}>{s.patientLabel}</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="participantType"
                      checked={participantType === "guest"}
                      onChange={() => setParticipantType("guest")}
                    />
                    <span style={{ color: "#1C1C1E" }}>{s.guestPatientLabel}</span>
                  </label>
                </div>
                {participantType === "patient" && (
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                      {s.selectPatient} *
                    </label>
                    <select
                      value={patientId}
                      onChange={(e) => setPatientId(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{ borderColor: "#CCCCCC" }}
                    >
                      <option value="">{s.selectPatient}</option>
                      {patients.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.fullName || p.email || p._id}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {participantType === "guest" && (
                  <>
                    <p className="text-sm mb-2" style={{ color: "#555" }}>
                      {s.guestPatientHint || "Patient not registered? Enter their details as guest (same as when creating an appointment)."}
                    </p>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                        {s.guestNameLabel || s.guestNamePlaceholder} *
                      </label>
                      <input
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder={s.guestNamePlaceholder}
                        className="w-full rounded-xl border px-3 py-2 text-sm"
                        style={{ borderColor: "#CCCCCC" }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                        {s.guestPhoneLabel || s.guestPhonePlaceholder} *
                      </label>
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder={s.guestPhonePlaceholder}
                        className="w-full rounded-xl border px-3 py-2 text-sm"
                        style={{ borderColor: "#CCCCCC" }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                        {s.guestEmailLabel || s.guestEmailPlaceholder}
                      </label>
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder={s.guestEmailPlaceholder}
                        className="w-full rounded-xl border px-3 py-2 text-sm"
                        style={{ borderColor: "#CCCCCC" }}
                      />
                    </div>
                  </>
                )}
              </>
            )}

            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                {s.startTime} *
              </label>
              <input
                type="datetime-local"
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
                required
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: "#CCCCCC" }}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                {s.endTime} *
              </label>
              <input
                type="datetime-local"
                value={scheduledEnd}
                onChange={(e) => setScheduledEnd(e.target.value)}
                required
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: "#CCCCCC" }}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                {s.titleLabel}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={s.titleLabel}
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: "#CCCCCC" }}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "#374151" }}>
                {s.notesLabel}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: "#CCCCCC" }}
              />
            </div>

            {error && (
              <p className="text-sm" style={{ color: "#991b1b" }}>
                {error}
              </p>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium"
                style={{ border: "1px solid #CCCCCC", color: "#555" }}
              >
                {s.cancel || "Cancel"}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl text-sm font-medium text-white disabled:opacity-60"
                style={{ backgroundColor: "#2563EB" }}
              >
                {submitting ? (isEditMode ? (s.updating || "Updating...") : (s.scheduling || "Scheduling...")) : (isEditMode ? (s.update || "Update") : (s.schedule || "Schedule"))}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
