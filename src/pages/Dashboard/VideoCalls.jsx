// src/pages/Dashboard/VideoCalls.jsx
// Page for managing and joining video calls. Active call is rendered in the layout so it does not unmount when switching routes.

import React, { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import api from "../../utils/axiosInstance";
import { fetchPatients } from "../../redux/slices/doctorSlice";
import CreateVideoRoomButton from "../../components/VideoCall/CreateVideoRoomButton";
import JoinVideoRoomForm from "../../components/VideoCall/JoinVideoRoomForm";
import ScheduledVideoCallsSection from "../../components/VideoCall/ScheduledVideoCallsSection";
import UpcomingAppointmentVideoCalls from "../../components/VideoCall/UpcomingAppointmentVideoCalls";
import ScheduleVideoCallModal from "../../components/VideoCall/ScheduleVideoCallModal";
import Toast, { useToast } from "../../components/ui/Toast";
import { useTranslation } from "../../hooks/useTranslation";
import { useActiveVideoCall } from "../../contexts/ActiveVideoCallContext";

export default function VideoCalls() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const v = t.videoCalls || {};
  const s = v.scheduledVideoCalls || {};
  const { toast, showToast, hideToast } = useToast();
  const { activeRoomId, setActiveRoomId, leaveAndClose } = useActiveVideoCall();
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const isDoctor = userType === "doctor";
  const isSecretary = userType === "secretary";
  const patientsFromRedux = useSelector((s) => s.doctor.patients) || [];

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editCall, setEditCall] = useState(null);
  const [schedulePatients, setSchedulePatients] = useState([]);
  const [scheduleDoctors, setScheduleDoctors] = useState([]);
  const [scheduleListKey, setScheduleListKey] = useState(0);
  const [scheduleLoading, setScheduleLoading] = useState(false);

  const handleRoomCreated = (roomId) => {
    setActiveRoomId(roomId);
  };

  const handleRoomJoined = (roomId) => {
    setActiveRoomId(roomId);
  };

  // When schedule modal opens, load patients (and doctors for secretary)
  useEffect(() => {
    if (!scheduleModalOpen || (!isDoctor && !isSecretary)) return;
    setScheduleLoading(true);
    if (isDoctor) {
      dispatch(fetchPatients()).finally(() => setScheduleLoading(false));
    } else {
      api.get("/secretaries/me/doctors")
        .then(({ data }) => {
          const doctors = data?.data?.doctors || data?.doctors || data?.data || [];
          const list = Array.isArray(doctors) ? doctors : [];
          setScheduleDoctors(list);
          if (list.length === 0) {
            setSchedulePatients([]);
            setScheduleLoading(false);
            return;
          }
          return Promise.all(
            list.map((doc) =>
              api.get(`/doctors/${doc._id}/patients`, { params: { page: 1, limit: 100 } })
                .then(({ data }) => {
                  const pts = data?.data?.patients || data?.patients || [];
                  return (Array.isArray(pts) ? pts : []).map((p) => ({
                    ...p,
                    doctorId: doc._id,
                    doctorName: doc.fullName || doc.name,
                  }));
                })
                .catch(() => [])
            )
          );
        })
        .then((results) => {
          if (Array.isArray(results)) {
            const all = results.flat();
            const unique = Array.from(new Map(all.map((p) => [p._id, p])).values());
            setSchedulePatients(unique);
          }
        })
        .catch(() => setSchedulePatients([]))
        .finally(() => setScheduleLoading(false));
    }
  }, [scheduleModalOpen, isDoctor, isSecretary, dispatch]);

  const scheduleModalPatients = isDoctor ? patientsFromRedux : schedulePatients;
  const handleScheduleSuccess = () => {
    showToast(editCall ? (s.successUpdated || "Video call updated") : (s.successScheduled || "Video call scheduled"), "success");
    setEditCall(null);
    setScheduleListKey((k) => k + 1);
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {v.title}
        </h1>
        <div className="flex items-center gap-3 flex-wrap">
          {activeRoomId && (
            <button
              onClick={leaveAndClose}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
              style={{
                backgroundColor: "#DC2626",
                color: "#FFFFFF",
              }}
              onMouseEnter={(e) => e.target.style.backgroundColor = "#B91C1C"}
              onMouseLeave={(e) => e.target.style.backgroundColor = "#DC2626"}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              {v.closeCall}
            </button>
          )}
          {(isDoctor || isSecretary) && (
            <button
              type="button"
              onClick={() => setScheduleModalOpen(true)}
              className="px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2"
              style={{ backgroundColor: "#2563EB", color: "#FFF" }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {s.scheduleVideoCall || "Programar llamada"}
            </button>
          )}
          {isDoctor && <CreateVideoRoomButton size="md" onRoomCreated={handleRoomCreated} />}
        </div>
      </div>

      {/* Join Room Form and list - only show when no active call (call is rendered in layout) */}
      {!activeRoomId && (
        <>
          <UpcomingAppointmentVideoCalls refreshTrigger={scheduleListKey} />

          <div className="rounded-2xl bg-white/90 p-6 shadow-md">
            <h2 className="text-lg font-semibold mb-4" style={{ color: "#1C1C1E" }}>
              {v.joinRoom}
            </h2>
            <p className="text-sm mb-4" style={{ color: "#555" }}>
              {v.joinRoomDescription}
            </p>
            <JoinVideoRoomForm onRoomJoined={handleRoomJoined} />
          </div>

          {/* Scheduled video calls (record of past and upcoming, separate from appointments) */}
          <ScheduledVideoCallsSection
            refreshTrigger={scheduleListKey}
            onEditCall={(isDoctor || isSecretary) ? (call) => { setEditCall(call); setScheduleModalOpen(true); } : undefined}
            onRefresh={() => setScheduleListKey((k) => k + 1)}
          />

          <ScheduleVideoCallModal
            open={scheduleModalOpen}
            onClose={() => { setScheduleModalOpen(false); setEditCall(null); }}
            onSuccess={handleScheduleSuccess}
            isSecretary={isSecretary}
            initialCall={editCall}
            patients={scheduleModalPatients}
            guestPatients={[]}
            doctors={scheduleDoctors}
          />
        </>
      )}

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
