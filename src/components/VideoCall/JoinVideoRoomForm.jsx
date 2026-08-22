// src/components/VideoCall/JoinVideoRoomForm.jsx
// Form component for joining a video room by room ID

import React, { useState, useRef } from "react";
import Toast, { useToast } from "../ui/Toast";
import { getVideoRoom } from "../../services/videoCall/videoRoomService";
import { useTranslation } from "../../hooks/useTranslation";

export default function JoinVideoRoomForm({ className = "", onRoomJoined }) {
  const { t } = useTranslation();
  const v = t.videoCall || {};
  const { toast, showToast, hideToast } = useToast();
  const [roomId, setRoomId] = useState("");
  const [validating, setValidating] = useState(false);
  const validatingRef = useRef(false);
  const lastValidatedRoomIdRef = useRef(null);

  const handleJoin = async (e) => {
    e.preventDefault();
    
    const trimmedRoomId = roomId.trim();
    if (!trimmedRoomId) {
      showToast(v.pleaseEnterRoomId, "error");
      return;
    }

    // Prevent duplicate validation calls
    if (validatingRef.current || lastValidatedRoomIdRef.current === trimmedRoomId) {
      return;
    }

    validatingRef.current = true;
    lastValidatedRoomIdRef.current = trimmedRoomId;
    setValidating(true);
    
    try {
      // Validate room exists and is not expired
      await getVideoRoom(trimmedRoomId);
      if (onRoomJoined) {
        onRoomJoined(trimmedRoomId);
      }
      setRoomId(""); // Clear input after successful join
    } catch (err) {
      // Silently handle 429 errors
      if (err?.response?.status === 429) {
        showToast(v.tooManyRequests, "error");
        return;
      }
      
      if (err?.response?.status === 404) {
        showToast(v.roomNotFoundShort, "error");
      } else if (err?.response?.status === 410) {
        showToast(v.roomExpiredShort, "error");
      } else {
        showToast(err?.message || v.errorValidatingRoom, "error");
      }
      lastValidatedRoomIdRef.current = null;
    } finally {
      setValidating(false);
      validatingRef.current = false;
    }
  };

  return (
    <>
      <form onSubmit={handleJoin} className={className}>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            placeholder={v.enterRoomId}
            className="flex-1 px-4 py-2 rounded-lg border outline-none focus:ring-2 focus:ring-blue-500"
            style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
            disabled={validating}
          />
          <button
            type="submit"
            disabled={validating || !roomId.trim()}
            className="px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "#70C1E3",
              color: "#1C1C1E",
            }}
          >
            {validating ? v.validating : v.join}
          </button>
        </div>
      </form>

      <Toast toast={toast} onClose={hideToast} />
    </>
  );
}
