// src/components/VideoCall/CreateVideoRoomButton.jsx
// Button component for creating a new video room

import React, { useState } from "react";
import { useSelector } from "react-redux";
import { createVideoRoom } from "../../services/videoCall/videoRoomService";
import Toast, { useToast } from "../ui/Toast";
import { useTranslation } from "../../hooks/useTranslation";

export default function CreateVideoRoomButton({ className = "", size = "md", onRoomCreated }) {
  const { t } = useTranslation();
  const v = t.videoCall || {};
  const { toast, showToast, hideToast } = useToast();
  const [creating, setCreating] = useState(false);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);

  // Only doctors can create rooms
  const canCreate = userType === "doctor";

  const sizeClasses = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-sm",
    lg: "px-6 py-3 text-base",
  };

  const handleCreateRoom = async () => {
    if (!canCreate) {
      showToast(v.onlyDoctorsCreate, "error");
      return;
    }

    setCreating(true);
    try {
      const room = await createVideoRoom({
        title: v.videoConsultation,
        expiresInHours: 24,
      });
      showToast(v.roomCreated, "success");
      if (onRoomCreated) {
        onRoomCreated(room.id);
      }
    } catch (err) {
      showToast(err?.message || v.errorCreating, "error");
    } finally {
      setCreating(false);
    }
  };

  if (!canCreate) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleCreateRoom}
        disabled={creating}
        className={`rounded-lg font-medium transition-colors flex items-center gap-2 ${sizeClasses[size]} ${className}`}
        style={{
          backgroundColor: creating ? "#9CA3AF" : "#70C1E3",
          color: "#1C1C1E",
          cursor: creating ? "not-allowed" : "pointer",
          opacity: creating ? 0.6 : 1,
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
        <span>{creating ? v.creatingRoom : v.newCall}</span>
      </button>

      <Toast toast={toast} onClose={hideToast} />
    </>
  );
}
