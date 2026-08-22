import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { format, parseISO, isValid } from "date-fns";
import { es } from "date-fns/locale";
import {
  fetchDoctorNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  selectNotifications,
  selectUnreadCount,
  selectNotificationsLoading,
  selectNotificationsError,
} from "../../redux/slices/notificationsSlice";
import { useTranslation } from "../../hooks/useTranslation";

function formatNotificationDate(createdAt) {
  if (!createdAt) return "";
  try {
    const d =
      typeof createdAt === "string" ? parseISO(createdAt) : new Date(createdAt);
    return isValid(d) ? format(d, "d MMM yyyy, HH:mm", { locale: es }) : "";
  } catch {
    return "";
  }
}

export default function Notifications() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const n = t.notifications || {};
  const c = t.common || {};
  const notifications = useSelector(selectNotifications);
  const unreadCount = useSelector(selectUnreadCount);
  const loading = useSelector(selectNotificationsLoading);
  const error = useSelector(selectNotificationsError);

  const userType =
    useSelector((s) => s.auth.userType) ||
    useSelector((s) => s.auth?.user?.type);
  const isDoctor = userType === "doctor";

  // S8: load the notifications, then mark them all read so the header bell
  // badge clears once the doctor has opened this view. Chained (not parallel)
  // so the fetch's list is in place before read-all flips unreadCount to 0.
  useEffect(() => {
    if (isDoctor) {
      dispatch(fetchDoctorNotifications({ unreadOnly: false })).then(() =>
        dispatch(markAllNotificationsRead()),
      );
    }
  }, [dispatch, isDoctor]);

  const handleMarkRead = (id, readAt) => {
    if (!readAt) dispatch(markNotificationRead(id));
  };

  const handleMarkAllRead = () => {
    dispatch(markAllNotificationsRead());
  };

  const handleDelete = (id) => {
    dispatch(deleteNotification(id));
  };

  const hasUnread = unreadCount > 0;

  if (!isDoctor) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl bg-white/90 p-8 shadow-xl">
        <h1 className="mb-4 text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {n.title || c.notifications || "Notificaciones"}
        </h1>
        <p className="text-sm" style={{ color: "#555" }}>
          {n.onlyDoctors ||
            "Las notificaciones están disponibles solo para doctores."}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {n.title || c.notifications || "Notificaciones"}
        </h1>
        {hasUnread && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="rounded-xl border px-4 py-2 text-sm font-medium transition-colors hover:bg-gray-50"
            style={{ borderColor: "#E5E7EB", color: "#70C1E3" }}
          >
            {n.markAllAsRead || "Marcar todas como leídas"}
          </button>
        )}
      </div>

      {error && (
        <div
          className="mb-4 rounded-xl border px-4 py-3 text-sm"
          style={{
            borderColor: "#FECACA",
            backgroundColor: "#FEF2F2",
            color: "#DC2626",
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div
            className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-[#70C1E3]"
            aria-hidden
          />
        </div>
      ) : notifications.length === 0 ? (
        <div
          className="rounded-xl border bg-white/90 px-6 py-12 text-center"
          style={{ borderColor: "#E5E7EB" }}
        >
          <p className="text-sm" style={{ color: "#555" }}>
            {n.noNotifications || "No tienes notificaciones."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {notifications.map((notification) => {
            const isUnread = !notification.readAt;
            const data = notification.data || {};
            const isAppointmentCancelled =
              notification.type === "appointment_cancelled_by_patient";
            const displayTitle = isAppointmentCancelled
              ? (n.appointmentCancelledByPatient || "Cita cancelada por el paciente")
              : notification.title;
            const displayBody = isAppointmentCancelled
              ? (data.reason === "patient_left"
                  ? (n.appointmentCancelledByPatientLeftBody ||
                      "{patientName} canceló su cita porque abandonó la plataforma.").replace(
                      /\{patientName\}/g,
                      data.patientName || (n.patientLabel || "El paciente"),
                    )
                  : (n.appointmentCancelledByPatientBody || "El paciente ha cancelado la cita."))
              : notification.body;

            return (
              <li
                key={notification._id}
                className="rounded-xl border bg-white shadow-md transition-shadow hover:shadow-lg"
                style={{
                  borderColor: isUnread
                    ? "rgba(112, 193, 227, 0.6)"
                    : "#E5E7EB",
                  borderLeftWidth: isUnread ? 4 : 1,
                }}
              >
                <div
                  className="flex cursor-pointer flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between"
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    handleMarkRead(notification._id, notification.readAt)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleMarkRead(notification._id, notification.readAt);
                    }
                  }}
                  aria-label={displayTitle}
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <h2
                      className="text-base font-semibold leading-tight"
                      style={{ color: "#1C1C1E" }}
                    >
                      {displayTitle}
                    </h2>
                    <p className="text-sm leading-snug" style={{ color: "#555" }}>
                      {displayBody}
                    </p>
                    {isAppointmentCancelled && data.patientName && (
                      <div
                        className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5"
                        style={{
                          backgroundColor: "rgba(112, 193, 227, 0.15)",
                          border: "1px solid rgba(112, 193, 227, 0.4)",
                        }}
                      >
                        <span className="text-xs font-medium uppercase tracking-wide" style={{ color: "#555" }}>
                          {n.patientLabel || "Paciente"}:
                        </span>
                        <span className="text-sm font-bold" style={{ color: "#1C1C1E" }}>
                          {data.patientName}
                        </span>
                      </div>
                    )}
                    <p className="text-xs" style={{ color: "#888" }}>
                      {formatNotificationDate(notification.createdAt)}
                    </p>
                    {isAppointmentCancelled &&
                      (data.appointmentId || data.patientName) && (
                        <Link
                          to="/citas"
                          className="inline-block text-sm font-semibold transition-opacity hover:opacity-90"
                          style={{ color: "#70C1E3" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {n.viewAppointments || "Ver citas"}
                        </Link>
                      )}
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-2 self-start">
                    {isUnread && (
                      <span
                        className="rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: "rgba(112, 193, 227, 0.25)",
                          color: "#1C1C1E",
                        }}
                      >
                        {n.new || "Nueva"}
                      </span>
                    )}
                    {/* Sits inside the card's mark-as-read click target, so it
                        must swallow the event or dismissing would also mark read. */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(notification._id);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label={n.deleteNotification || "Eliminar notificación"}
                      title={n.deleteNotification || "Eliminar notificación"}
                      className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
