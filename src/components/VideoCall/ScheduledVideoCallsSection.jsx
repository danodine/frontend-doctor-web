// src/components/VideoCall/ScheduledVideoCallsSection.jsx
// Record of past and upcoming scheduled video calls (separate from appointment types)

import React, { useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { getScheduledVideoCalls, deleteScheduledVideoCall } from "../../services/videoCall/scheduledVideoCallService";
import { useTranslation } from "../../hooks/useTranslation";
import { parseUTC } from "../../utils/dateUtils";
import { getAppointmentStatusStyle } from "../../constants/config";

const STATUS_KEYS = {
  scheduled: "statusScheduled",
  in_progress: "statusInProgress",
  completed: "statusCompleted",
  cancelled: "statusCancelled",
  no_show: "statusNoShow",
};

function formatDateTime(isoString) {
  if (!isoString) return "—";
  try {
    const d = parseUTC(isoString);
    return d.toLocaleString(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return isoString;
  }
}

function getParticipantLabel(call) {
  if (call?.patient) {
    const p = call.patient;
    const name = [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
    return name || p.email || "—";
  }
  if (call?.guestPatient) {
    const g = call.guestPatient;
    return g.name || g.email || "—";
  }
  return "—";
}

function CallCard({ call, strings, onEdit, onRemove, canEdit }) {
  const statusKey = STATUS_KEYS[call.status] || call.status;
  const statusLabel = strings[statusKey] || call.status;
  const canJoin =
    call.videoRoomUrl &&
    (call.status === "scheduled" || call.status === "in_progress");
  const [removing, setRemoving] = useState(false);

  const handleRemove = () => {
    if (!window.confirm(strings.confirmRemove ?? "¿Eliminar esta llamada programada?")) return;
    setRemoving(true);
    onRemove?.(call)
      .finally(() => setRemoving(false));
  };

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
      style={{ borderColor: "#E5E7EB", backgroundColor: "#FAFAFA" }}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium" style={{ color: "#1C1C1E" }}>
          {getParticipantLabel(call)}
        </p>
        <p className="text-sm mt-0.5" style={{ color: "#555" }}>
          {formatDateTime(call.scheduledStart)}
          {call.scheduledEnd && ` – ${formatDateTime(call.scheduledEnd)}`}
        </p>
        {/* Standardized status colors from the central platform config (S21/S22). */}
        <span
          className="inline-block mt-2 px-2 py-0.5 rounded text-xs font-medium"
          style={{
            backgroundColor: getAppointmentStatusStyle(call.status).bgColor,
            color: getAppointmentStatusStyle(call.status).color,
          }}
        >
          {statusLabel}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {canEdit && (
          <>
            <button
              type="button"
              onClick={() => onEdit?.(call)}
              className="p-2 rounded-lg transition-colors hover:bg-gray-200"
              title={strings.edit ?? "Editar"}
              aria-label={strings.edit ?? "Editar"}
            >
              <Pencil className="w-4 h-4" style={{ color: "#374151" }} />
            </button>
            <button
              type="button"
              onClick={handleRemove}
              disabled={removing}
              className="p-2 rounded-lg transition-colors hover:bg-red-100 disabled:opacity-50"
              title={strings.remove ?? "Eliminar"}
              aria-label={strings.remove ?? "Eliminar"}
            >
              <Trash2 className="w-4 h-4" style={{ color: "#991B1B" }} />
            </button>
          </>
        )}
        {canJoin && (
          <a
            href={call.videoRoomUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{ backgroundColor: "#2563EB", color: "#FFF" }}
          >
            {strings.joinCall}
          </a>
        )}
      </div>
    </div>
  );
}

export default function ScheduledVideoCallsSection({
  refreshTrigger = 0,
  onEditCall,
  onRefresh,
}) {
  const { t } = useTranslation();
  const s = t.videoCalls?.scheduledVideoCalls || {};
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState({ upcoming: [], past: [] });
  const [internalRefresh, setInternalRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getScheduledVideoCalls()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || s.errorLoadingScheduled || "Error loading");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [refreshTrigger, internalRefresh]);

  const canEdit = !!(onEditCall || onRefresh);
  const handleRemove = (call) =>
    deleteScheduledVideoCall(call._id).then(() => {
      onRefresh?.();
      setInternalRefresh((k) => k + 1);
    });

  if (loading) {
    return (
      <div className="rounded-2xl bg-white/90 p-6 shadow-md">
        <h2 className="text-lg font-semibold mb-4" style={{ color: "#1C1C1E" }}>
          {s.title || "Scheduled video calls"}
        </h2>
        <p className="text-sm" style={{ color: "#555" }}>
          {s.loadingScheduled ?? "Loading..."}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-white/90 p-6 shadow-md">
        <h2 className="text-lg font-semibold mb-4" style={{ color: "#1C1C1E" }}>
          {s.title || "Scheduled video calls"}
        </h2>
        <p className="text-sm" style={{ color: "#991b1b" }}>
          {s.errorLoadingScheduled ?? "Error loading scheduled calls"}: {error}
        </p>
      </div>
    );
  }

  const hasUpcoming = data.upcoming?.length > 0;
  const hasPast = data.past?.length > 0;
  if (!hasUpcoming && !hasPast) {
    return (
      <div className="rounded-2xl bg-white/90 p-6 shadow-md">
        <h2 className="text-lg font-semibold mb-4" style={{ color: "#1C1C1E" }}>
          {s.title || "Scheduled video calls"}
        </h2>
        <p className="text-sm" style={{ color: "#555" }}>
          {s.noScheduled ?? "No scheduled video calls."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white/90 p-6 shadow-md space-y-6">
      <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
        {s.title || "Scheduled video calls"}
      </h2>
      <p className="text-sm -mt-4" style={{ color: "#555" }}>
        {s.subtitle ?? "Past and upcoming video calls (separate from appointments)."}
      </p>

      {hasUpcoming && (
        <section>
          <h3 className="text-sm font-medium mb-3" style={{ color: "#374151" }}>
            {s.upcoming ?? "Upcoming"}
          </h3>
          <ul className="space-y-3">
            {data.upcoming.map((call) => (
              <li key={call._id}>
                <CallCard
                  call={call}
                  strings={s}
                  canEdit={canEdit}
                  onEdit={onEditCall}
                  onRemove={handleRemove}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasPast && (
        <section>
          <h3 className="text-sm font-medium mb-3" style={{ color: "#374151" }}>
            {s.past ?? "Past"}
          </h3>
          <ul className="space-y-3">
            {data.past.map((call) => (
              <li key={call._id}>
                <CallCard
                  call={call}
                  strings={s}
                  canEdit={canEdit}
                  onEdit={onEditCall}
                  onRemove={handleRemove}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
