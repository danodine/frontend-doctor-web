// src/components/VideoCall/StandaloneVideoCall.jsx
// Inline component for standalone video calls (no appointment required)

import React, { useEffect, useRef, useState } from "react";
import { useStandaloneVideoCall } from "../../services/videoCall/useStandaloneVideoCall";
import { useVideoCallPip } from "../../services/videoCall/useVideoCallPip";
import { getVideoRoom } from "../../services/videoCall/videoRoomService";
import Toast, { useToast } from "../ui/Toast";
import { parseUTC } from "../../utils/dateUtils";
import { format } from "date-fns";
import { es as dateFnsEsLocale } from "date-fns/locale/es";
import { useTranslation } from "../../hooks/useTranslation";

export default function StandaloneVideoCall({ roomId, onRoomDeleted, onClose, onLeaveCall, isMinimized = false }) {
  const { t } = useTranslation();
  const v = t.videoCall || {};
  const { toast, showToast, hideToast } = useToast();
  const containerRef = useRef(null);
  const videoWrapperRef = useRef(null);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [roomInfo, setRoomInfo] = useState(null);
  const roomInfoLoadedRef = useRef(false);
  const roomInfoLoadingRef = useRef(false);
  const lastRoomIdRef = useRef(null);

  // Reset refs when roomId changes
  useEffect(() => {
    if (!roomId) {
      roomInfoLoadedRef.current = false;
      roomInfoLoadingRef.current = false;
      lastRoomIdRef.current = null;
    }
  }, [roomId]);

  const {
    loading,
    error,
    isInCall,
    connectionStatus,
    permissions,
    joinCall,
    leaveCall,
  } = useStandaloneVideoCall(roomId, {
    onCallEnd: () => {
      showToast(v.leftCall, "success");
      if (onClose) onClose();
    },
    onError: (err) => {
      showToast(err?.message || v.errorCall, "error");
    },
  });

  const { openPip, closePip, isPipOpen, pipSupported } = useVideoCallPip(videoWrapperRef, isInCall, {
    autoOpenOnTabSwitch: false,
  });

  // Expose leaveCall function to parent component
  useEffect(() => {
    if (onLeaveCall && leaveCall) {
      onLeaveCall(leaveCall);
    }
  }, [onLeaveCall, leaveCall]);

  // Load room info (with deduplication)
  useEffect(() => {
    if (!roomId) return;
    
    // Prevent duplicate calls
    if (roomInfoLoadingRef.current || (roomInfoLoadedRef.current && lastRoomIdRef.current === roomId)) {
      return;
    }

    roomInfoLoadingRef.current = true;
    lastRoomIdRef.current = roomId;

    getVideoRoom(roomId)
      .then((room) => {
        setRoomInfo(room);
        roomInfoLoadedRef.current = true;
      })
      .catch((err) => {
        // Handle specific error codes as per documentation
        if (err?.response?.status === 404) {
          showToast(v.roomNotFound, "error");
        } else if (err?.response?.status === 410) {
          showToast(v.roomExpired, "error");
          if (onRoomDeleted) onRoomDeleted();
        } else if (err?.response?.status === 401) {
          showToast(v.unauthorized, "error");
        } else if (err?.response?.status === 429) {
          return;
        } else {
          const errorMsg = err?.response?.data?.message || err?.message || v.errorLoadingRoom;
          showToast(errorMsg, "error");
        }
        roomInfoLoadedRef.current = false;
      })
      .finally(() => {
        roomInfoLoadingRef.current = false;
      });
  }, [roomId, showToast, onRoomDeleted]);

  // Store joinCall in ref to avoid dependency issues
  const joinCallRef = useRef(joinCall);
  useEffect(() => {
    joinCallRef.current = joinCall;
  }, [joinCall]);

  // Auto-join call when roomId is set (with deduplication)
  const hasJoinedRef = useRef(false);
  const lastJoinedRoomIdRef = useRef(null);
  
  useEffect(() => {
    if (!roomId || !containerRef.current) return;
    
    // Reset if roomId changed
    if (lastJoinedRoomIdRef.current !== roomId) {
      hasJoinedRef.current = false;
      lastJoinedRoomIdRef.current = roomId;
    }
    
    // Prevent duplicate join calls
    if (hasJoinedRef.current) return;

    // Small delay to ensure container is mounted and prevent duplicate calls
    const timer = setTimeout(() => {
      if (containerRef.current && !hasJoinedRef.current) {
        hasJoinedRef.current = true;
        joinCallRef.current(containerRef.current).catch(() => {
          // Reset on error to allow retry
          hasJoinedRef.current = false;
        });
      }
    }, 200);

    return () => {
      clearTimeout(timer);
    };
  }, [roomId]); // Only depend on roomId

  const handleCopyText = async (textToCopy) => {
    if (!textToCopy) {
      showToast(v.noTextToCopy, "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast(v.copiedToClipboard, "success");
    } catch (err) {
      const textArea = document.createElement("textarea");
      textArea.value = textToCopy;
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand("copy");
        showToast(v.copiedToClipboard, "success");
      } catch (e) {
        showToast(v.copyError, "error");
      }
      document.body.removeChild(textArea);
    }
  };

  const formatExpirationDate = (expiresAt) => {
    if (!expiresAt) return v.notAvailable;
    try {
      const date = parseUTC(expiresAt);
      return format(date, "dd 'de' MMMM 'de' yyyy HH:mm", { locale: dateFnsEsLocale });
    } catch {
      return v.notAvailable;
    }
  };

  const getConnectionStatusText = () => {
    switch (connectionStatus) {
      case "connecting": return v.connecting;
      case "connected": return v.connected;
      case "error": return v.connectionError;
      default: return v.disconnected;
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case "connecting": return "#F59E0B";
      case "connected": return "#34B233";
      case "error": return "#DC2626";
      default: return "#6B7280";
    }
  };

  if (!roomId) {
    return null;
  }

  return (
    <div className="w-full h-full flex flex-col">
      {/* Minimal Header - Only show connection status and invite button */}
      {(connectionStatus !== "disconnected" || isInCall) && (
        <div className="flex items-center justify-between p-3 bg-white/90 rounded-t-2xl border-b" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-center gap-2">
            {connectionStatus !== "disconnected" && (
              <>
                <div
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: getConnectionStatusColor() }}
                />
                <span className="text-xs font-medium" style={{ color: "#555" }}>
                  {getConnectionStatusText()}
                </span>
              </>
            )}
          </div>
          {isInCall && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowInvitePanel(!showInvitePanel)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                style={{
                  backgroundColor: showInvitePanel ? "#70C1E3" : "#F9FAFB",
                  color: showInvitePanel ? "#FFFFFF" : "#1C1C1E",
                }}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                {v.invite}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Invite Modal Popup */}
      {showInvitePanel && roomId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 sm:p-8"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowInvitePanel(false);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-lg bg-white px-8 py-12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                {v.shareRoomTitle}
              </h3>
              <button
                onClick={() => setShowInvitePanel(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <p className="text-sm mb-4" style={{ color: "#555" }}>
              {v.shareRoomDescription}
            </p>

            <div className="mb-4">
              <label className="text-xs font-medium mb-2 block" style={{ color: "#1C1C1E" }}>
                {v.roomIdLabel}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={roomId}
                  className="flex-1 px-4 py-3 rounded-lg bg-gray-50 text-sm border font-mono"
                  style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
                  onClick={(e) => e.target.select()}
                />
                <button
                  onClick={() => {
                    handleCopyText(roomId);
                    showToast(v.roomIdCopied, "success");
                  }}
                  className="px-4 py-3 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 flex-shrink-0"
                  style={{
                    backgroundColor: "#70C1E3",
                    color: "#1C1C1E",
                  }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  {v.copy}
                </button>
              </div>
            </div>

            {roomInfo?.expiresAt && (
              <p className="text-xs text-center" style={{ color: "#555" }}>
                <strong>{v.expires}</strong> {formatExpirationDate(roomInfo.expiresAt)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Video Container - Let Daily.co UI be the main focus (moved to PiP when user switches tab) */}
      <div 
        ref={videoWrapperRef}
        className="relative flex-1 w-full overflow-hidden bg-black"
        style={{ 
          minHeight: "calc(100vh - 200px)",
          height: "70vh",
        }}
      >
        {/* Minimal loading overlay - only show briefly */}
        {loading && connectionStatus === "connecting" && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-black/80">
            <div className="text-center">
              <div className="w-12 h-12 border-3 rounded-full animate-spin mx-auto mb-3" style={{ borderColor: "#70C1E3", borderTopColor: "transparent" }} />
              <p className="text-sm text-white">{v.connecting}</p>
            </div>
          </div>
        )}

        {/* Minimal error overlay */}
        {error && !loading && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-black/80">
            <div className="text-center bg-white rounded-xl p-6 max-w-sm mx-4">
              <div className="text-3xl mb-3" style={{ color: "#DC2626" }}>⚠️</div>
              <p className="text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>{v.error}</p>
              <p className="text-xs mb-4" style={{ color: "#555" }}>{error}</p>
              <button
                onClick={() => {
                  hasJoinedRef.current = false;
                  if (containerRef.current) {
                    joinCallRef.current(containerRef.current);
                  }
                }}
                className="px-4 py-2 rounded-lg text-xs font-medium transition-colors"
                style={{
                  backgroundColor: "#70C1E3",
                  color: "#1C1C1E",
                }}
              >
                {v.retry}
              </button>
            </div>
          </div>
        )}

        {/* Daily.co iframe container - full size, no wrapping */}
        <div
          ref={containerRef}
          className="absolute inset-0 w-full h-full"
          style={{ zIndex: loading && connectionStatus === "connecting" ? 0 : 1 }}
        />
      </div>

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
