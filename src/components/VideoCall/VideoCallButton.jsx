// src/components/VideoCall/VideoCallButton.jsx
// Button component for starting video calls

import React, { useState } from "react";
import { useSelector } from "react-redux";
import { hasVideoRoom, isVideoRoomExpired } from "../../services/videoCall/videoCallService";
import { parseUTC } from "../../utils/dateUtils";
import VideoCallModal from "./VideoCallModal";

export default function VideoCallButton({ appointment, className = "", size = "md" }) {
  const [showModal, setShowModal] = useState(false);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const authUser = useSelector((s) => s.auth.user);

  // Check if user can create rooms (doctor or secretary)
  const canCreateRoom = userType === "doctor" || userType === "secretary";

  // Check if room exists and is valid
  const roomExists = hasVideoRoom(appointment);
  const roomExpired = isVideoRoomExpired(appointment);

  // Check if appointment is in the past. Prefer the explicit end; if it's
  // missing, derive it from start + the type duration so a past video call is
  // still reliably disabled ("Llamada Finalizada").
  const appointmentEnd = appointment?.end || appointment?.endTime || appointment?.endDate;
  const appointmentStartRaw =
    appointment?.start || appointment?.startTime || appointment?.startDate;
  const endTime = appointmentEnd
    ? parseUTC(appointmentEnd)
    : appointmentStartRaw
      ? new Date(
          parseUTC(appointmentStartRaw).getTime() +
            (appointment?.appointmentType?.defaultDurationMinutes || 30) * 60000,
        )
      : null;
  const isPast = endTime && endTime < new Date();

  // Joining (not creating) a room is only allowed starting 5 minutes before
  // the appointment — enforced authoritatively by the backend (both via
  // Daily.co's own `nbf` and a pre-check in getVideoToken), mirrored here so
  // the button shows a clear disabled state instead of erroring on click.
  // Secretaries manage the room rather than participate, so they're exempt,
  // matching the backend's exemption.
  const appointmentStart = appointment?.start || appointment?.startTime || appointment?.startDate;
  const joinOpensAt = appointmentStart
    ? new Date(parseUTC(appointmentStart).getTime() - 5 * 60 * 1000)
    : null;
  const isTooEarlyToJoin =
    userType !== "secretary" && joinOpensAt && new Date() < joinOpensAt;

  // Determine button text and state
  const getButtonState = () => {
    if (isPast) {
      return { text: "Llamada Finalizada", disabled: true, variant: "gray" };
    }
    if (roomExists && !roomExpired && isTooEarlyToJoin) {
      return { text: "Disponible 5 min antes", disabled: true, variant: "gray" };
    }
    if (roomExists && !roomExpired) {
      return { text: "Unirse a Llamada", disabled: false, variant: "primary" };
    }
    if (canCreateRoom) {
      return { text: "Iniciar Llamada", disabled: false, variant: "primary" };
    }
    return { text: "Esperando Sala", disabled: true, variant: "gray" };
  };

  const buttonState = getButtonState();
  const sizeClasses = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-sm",
    lg: "px-6 py-3 text-base",
  };

  const variantClasses = {
    primary: {
      backgroundColor: "#70C1E3",
      color: "#1C1C1E",
      hover: "hover:opacity-90",
    },
    gray: {
      backgroundColor: "#9CA3AF",
      color: "#FFFFFF",
      hover: "",
    },
  };

  const handleClick = () => {
    if (!buttonState.disabled) {
      setShowModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={buttonState.disabled}
        className={`rounded-lg font-medium transition-colors flex items-center gap-2 ${sizeClasses[size]} ${variantClasses[buttonState.variant].hover} ${className}`}
        style={{
          backgroundColor: buttonState.disabled ? "#9CA3AF" : variantClasses[buttonState.variant].backgroundColor,
          color: variantClasses[buttonState.variant].color,
          cursor: buttonState.disabled ? "not-allowed" : "pointer",
          opacity: buttonState.disabled ? 0.6 : 1,
        }}
      >
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
          />
        </svg>
        <span>{buttonState.text}</span>
      </button>

      {showModal && (
        <VideoCallModal
          appointmentId={appointment?._id}
          appointment={appointment}
          onClose={() => setShowModal(false)}
          canCreateRoom={canCreateRoom}
        />
      )}
    </>
  );
}
