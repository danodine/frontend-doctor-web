// src/components/VideoCall/VideoCallModal.jsx
// Modal component for video calls using Daily.co

import React, { useEffect, useRef, useState } from "react";
import { useVideoCall } from "../../services/videoCall/useVideoCall";
import { useVideoCallPip } from "../../services/videoCall/useVideoCallPip";
import Toast, { useToast } from "../ui/Toast";
import { parseUTC } from "../../utils/dateUtils";

export default function VideoCallModal({ appointmentId, appointment, onClose, canCreateRoom = false }) {
  const { toast, showToast, hideToast } = useToast();
  const containerRef = useRef(null);
  const videoWrapperRef = useRef(null);
  // Guard so the call starts exactly once per modal open. Without it the
  // auto-start effect re-fired on every re-render (startCall's identity changes
  // each render), creating a SECOND Daily frame → "Duplicate DailyIframe
  // instances are not allowed" and an immediate "Error de conexión".
  const startedRef = useRef(false);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [roomInfo, setRoomInfo] = useState(null);

  const {
    loading,
    error,
    isInCall,
    connectionStatus,
    roomUrl,
    startCall,
    leaveCall,
    endRoom,
    createRoom,
  } = useVideoCall(appointmentId, {
    onCallEnd: () => {
      showToast("Has salido de la llamada", "success");
      onClose();
    },
    onError: (err) => {
      showToast(err?.message || "Error en la video llamada", "error");
    },
  });

  const { openPip, closePip, isPipOpen, pipSupported } = useVideoCallPip(videoWrapperRef, isInCall, {
    autoOpenOnTabSwitch: true,
  });

  // Update room info when roomUrl changes
  useEffect(() => {
    if (roomUrl || appointment?.videoRoom?.roomUrl) {
      const url = roomUrl || appointment?.videoRoom?.roomUrl;
      const expiresAt = appointment?.videoRoom?.expiresAt;
      setRoomInfo({
        roomUrl: url,
        expiresAt: expiresAt,
      });
    }
  }, [roomUrl, appointment]);

  // Auto-start call when modal opens — exactly once (guarded by startedRef).
  useEffect(() => {
    if (startedRef.current) return;
    if (appointmentId && containerRef.current) {
      const hasRoom = appointment?.videoRoom?.roomUrl;
      if (hasRoom || canCreateRoom) {
        startedRef.current = true;
        startCall(containerRef.current);
      } else {
        // No room and the user can't create one — allow a later auto-start
        // if the room appears (don't latch the guard).
        showToast("La sala de video no ha sido creada aún", "error");
      }
    }
  }, [appointmentId, appointment, canCreateRoom, startCall, showToast]);

  // Reset the once-guard whenever the modal targets a different appointment.
  useEffect(() => {
    startedRef.current = false;
  }, [appointmentId]);

  const handleLeave = async () => {
    await leaveCall();
  };

  const handleEndRoom = async () => {
    if (window.confirm("¿Estás seguro de que deseas finalizar la sala de video? Esto afectará a todos los participantes.")) {
      await endRoom();
    }
  };

  const handleCopyRoomUrl = async () => {
    const urlToCopy = roomInfo?.roomUrl || roomUrl || appointment?.videoRoom?.roomUrl;
    if (!urlToCopy) {
      showToast("No hay URL de sala disponible", "error");
      return;
    }

    try {
      await navigator.clipboard.writeText(urlToCopy);
      showToast("URL copiada al portapapeles", "success");
    } catch (err) {
      // Fallback for older browsers
      const textArea = document.createElement("textarea");
      textArea.value = urlToCopy;
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand("copy");
        showToast("URL copiada al portapapeles", "success");
      } catch (e) {
        showToast("Error al copiar la URL", "error");
      }
      document.body.removeChild(textArea);
    }
  };

  const formatExpirationDate = (expiresAt) => {
    if (!expiresAt) return "No disponible";
    try {
      const date = parseUTC(expiresAt);
      return date.toLocaleString("es-ES", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "No disponible";
    }
  };

  const getConnectionStatusText = () => {
    switch (connectionStatus) {
      case "connecting":
        return "Conectando...";
      case "connected":
        return "Conectado";
      case "error":
        return "Error de conexión";
      default:
        return "Desconectado";
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case "connecting":
        return "#F59E0B"; // Amber
      case "connected":
        return "#34B233"; // Green
      case "error":
        return "#DC2626"; // Red
      default:
        return "#6B7280"; // Gray
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 sm:p-8"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isInCall) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-6xl rounded-lg bg-white shadow-2xl flex flex-col"
        style={{ height: "90vh", maxHeight: "800px" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Invite Panel */}
        {showInvitePanel && (roomInfo?.roomUrl || roomUrl || appointment?.videoRoom?.roomUrl) && (
          <div className="p-4 border-b bg-blue-50" style={{ borderColor: "#E5E7EB" }}>
            <div className="mb-3">
              <h3 className="text-sm font-semibold mb-2" style={{ color: "#1C1C1E" }}>
                Compartir Sala de Video
              </h3>
              <div className="mb-3 p-2 rounded-lg bg-amber-100 border" style={{ borderColor: "#F59E0B" }}>
                <p className="text-xs font-medium mb-1" style={{ color: "#92400E" }}>
                  🧪 Modo de Prueba
                </p>
                <p className="text-xs" style={{ color: "#78350F" }}>
                  Para invitar a otros doctores: comparte el ID de la cita y la URL de la sala. El doctor invitado necesitará acceder a esta cita en el sistema para obtener un token de acceso.
                </p>
              </div>
              <p className="text-xs mb-3" style={{ color: "#555" }}>
                Comparte esta información con pacientes u otros doctores (para pruebas). Los invitados necesitarán iniciar sesión y acceder a esta cita para unirse.
              </p>
            </div>
            
            {/* Appointment ID for Testing */}
            {appointmentId && (
              <div className="mb-3">
                <label className="text-xs font-medium mb-1 block" style={{ color: "#1C1C1E" }}>
                  ID de Cita (para pruebas con otros doctores):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={appointmentId}
                    className="flex-1 px-3 py-2 rounded-lg bg-white text-sm border font-mono"
                    style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
                    onClick={(e) => e.target.select()}
                  />
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(appointmentId);
                        showToast("ID de cita copiado", "success");
                      } catch (err) {
                        const textArea = document.createElement("textarea");
                        textArea.value = appointmentId;
                        document.body.appendChild(textArea);
                        textArea.select();
                        try {
                          document.execCommand("copy");
                          showToast("ID de cita copiado", "success");
                        } catch (e) {
                          showToast("Error al copiar", "error");
                        }
                        document.body.removeChild(textArea);
                      }
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: "#6366F1",
                      color: "#FFFFFF",
                    }}
                  >
                    Copiar ID
                  </button>
                </div>
              </div>
            )}

            {/* Room URL */}
            <div className="mb-3">
              <label className="text-xs font-medium mb-1 block" style={{ color: "#1C1C1E" }}>
                URL de la Sala:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={roomInfo?.roomUrl || roomUrl || appointment?.videoRoom?.roomUrl || ""}
                  className="flex-1 px-3 py-2 rounded-lg bg-white text-sm border font-mono"
                  style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
                  onClick={(e) => e.target.select()}
                />
                <button
                  onClick={handleCopyRoomUrl}
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                  style={{
                    backgroundColor: "#70C1E3",
                    color: "#1C1C1E",
                  }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  Copiar URL
                </button>
              </div>
            </div>

            {/* Instructions for Other Doctors */}
            <div className="mb-3 p-3 rounded-lg bg-white border" style={{ borderColor: "#E5E7EB" }}>
              <p className="text-xs font-semibold mb-2" style={{ color: "#1C1C1E" }}>
                Instrucciones para otros doctores (pruebas):
              </p>
              <ol className="text-xs space-y-1 list-decimal list-inside" style={{ color: "#555" }}>
                <li>Inicia sesión en el sistema como doctor</li>
                <li>Accede a la cita con ID: <code className="px-1 py-0.5 bg-gray-100 rounded">{appointmentId}</code></li>
                <li>Haz clic en "Unirse a Llamada" en la cita</li>
                <li>El sistema generará automáticamente un token de acceso</li>
              </ol>
            </div>

            {roomInfo?.expiresAt && (
              <p className="text-xs" style={{ color: "#555" }}>
                <strong>Expira:</strong> {formatExpirationDate(roomInfo.expiresAt)}
              </p>
            )}
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold" style={{ color: "#1C1C1E" }}>
              video llamada
            </h2>
            {connectionStatus !== "disconnected" && (
              <div className="flex items-center gap-2">
                <div
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: getConnectionStatusColor() }}
                />
                <span className="text-sm" style={{ color: "#555" }}>
                  {getConnectionStatusText()}
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isInCall && pipSupported && (
              <button
                type="button"
                onClick={() => (isPipOpen ? closePip() : openPip())}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                style={{
                  backgroundColor: isPipOpen ? "#70C1E3" : "#F9FAFB",
                  color: isPipOpen ? "#FFFFFF" : "#1C1C1E",
                  border: isPipOpen ? "none" : "1px solid #E5E7EB",
                }}
                title={isPipOpen ? "Cerrar ventana flotante" : "Abrir en ventana flotante (navega mientras hablas)"}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
                {isPipOpen ? "Cerrar PiP" : "Ventana flotante"}
              </button>
            )}
            {canCreateRoom && (roomInfo?.roomUrl || roomUrl || appointment?.videoRoom?.roomUrl) && (
              <button
                onClick={() => setShowInvitePanel(!showInvitePanel)}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                style={{
                  backgroundColor: showInvitePanel ? "#6366F1" : "#70C1E3",
                  color: "#FFFFFF",
                }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                Invitar
              </button>
            )}
            {isInCall && canCreateRoom && (
              <button
                onClick={handleEndRoom}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{
                  backgroundColor: "#DC2626",
                  color: "#FFFFFF",
                }}
              >
                Finalizar Sala
              </button>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
              style={{ color: "#555" }}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Video Container (moved to PiP when user switches tab) */}
        <div ref={videoWrapperRef} className="flex-1 relative bg-black rounded-b-2xl overflow-hidden">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-900 z-10">
              <div className="text-center">
                <div className="w-16 h-16 border-4 border-white border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white text-sm">Conectando a la llamada...</p>
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-900 z-10">
              <div className="text-center p-6">
                <div className="text-red-500 text-4xl mb-4">⚠️</div>
                <p className="text-white text-lg font-semibold mb-2">Error</p>
                <p className="text-gray-300 text-sm mb-4">{error}</p>
                {canCreateRoom && (
                  <button
                    onClick={() => startCall(containerRef.current)}
                    className="px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors"
                  >
                    Reintentar
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Daily.co iframe container */}
          <div
            ref={containerRef}
            className="w-full h-full"
            style={{ minHeight: "400px" }}
          />
        </div>

        {/* Controls */}
        {isInCall && (
          <div className="p-4 border-t bg-gray-50" style={{ borderColor: "#E5E7EB" }}>
            <div className="flex items-center justify-center gap-4">
              <button
                onClick={handleLeave}
                className="px-6 py-3 rounded-lg text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: "#DC2626",
                  color: "#FFFFFF",
                }}
              >
                Salir de la Llamada
              </button>
            </div>
          </div>
        )}
      </div>

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
