// src/services/videoCall/useStandaloneVideoCall.js
// React hook for managing standalone video calls (no appointment required)

import { useState, useEffect, useRef, useCallback } from "react";
import { getVideoRoomToken } from "./videoRoomService";
import {
  createDailyFrame,
  joinDailyRoom,
  leaveDailyRoom,
  destroyDailyFrame,
  setupDailyEventListeners,
} from "./dailyService";

/**
 * Custom hook for managing standalone video calls
 * @param {string} roomId - The room ID
 * @param {Object} options - Options for the hook
 * @returns {Object} Video call state and methods
 */
export const useStandaloneVideoCall = (roomId, options = {}) => {
  const {
    autoJoin = false,
    onCallEnd,
    onError,
    onParticipantJoined,
    onParticipantLeft,
  } = options;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isInCall, setIsInCall] = useState(false);
  const [roomUrl, setRoomUrl] = useState(null);
  const [token, setToken] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("disconnected"); // disconnected, connecting, connected, error

  const dailyInstanceRef = useRef(null);
  const containerRef = useRef(null);
  const cleanupRef = useRef(null);
  const joiningRef = useRef(false);
  const lastRoomIdRef = useRef(null);
  const connectionStatusRef = useRef("disconnected");

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Clean up event listeners first
      if (cleanupRef.current) {
        try {
          cleanupRef.current();
        } catch (err) {
          // Silently handle cleanup errors
        }
        cleanupRef.current = null;
      }
      
      // Then leave the room, then destroy the frame
      if (dailyInstanceRef.current) {
        // Leave room first (before destroying)
        leaveDailyRoom(dailyInstanceRef.current)
          .catch(() => {
            // Silently handle leave errors - iframe might already be destroyed
          })
          .finally(() => {
            // Destroy frame after leaving (or if leave failed)
            destroyDailyFrame(dailyInstanceRef.current);
            dailyInstanceRef.current = null;
          });
      }
    };
  }, []);

  /**
   * Get video token and join the call
   */
  const joinCall = useCallback(
    async (containerElement = null) => {
      if (!roomId) {
        setError("ID de sala no válido");
        return false;
      }

      // Prevent duplicate join calls
      if (joiningRef.current || (lastRoomIdRef.current === roomId && isInCall)) {
        return false;
      }

      joiningRef.current = true;
      lastRoomIdRef.current = roomId;
      setLoading(true);
      setError(null);
      setConnectionStatus("connecting");
      connectionStatusRef.current = "connecting";

      try {
        // Get token
        const tokenData = await getVideoRoomToken(roomId);
        
        // Debug: Log token info (without exposing full token)
        
        setToken(tokenData.token);
        setRoomUrl(tokenData.roomUrl);
        setPermissions(tokenData.permissions || { isOwner: false, canEndRoom: false });

        // Get container element
        const container = containerElement || containerRef.current;
        if (!container) {
          throw new Error("Contenedor de video no encontrado");
        }

        // Create Daily.co frame (awaits teardown of any lingering instance)
        const dailyInstance = await createDailyFrame(container, {
          showLeaveButton: true,
          iframeStyle: {
            width: "100%",
            height: "100%",
            border: "none",
            borderRadius: "0px", // No border radius for full coverage
            position: "absolute",
            top: 0,
            left: 0,
          },
        });

        dailyInstanceRef.current = dailyInstance;

        // Set up event listeners BEFORE joining
        cleanupRef.current = setupDailyEventListeners(dailyInstance, {
          onJoinedMeeting: () => {
            // This fires when we successfully join the meeting
            setIsInCall(true);
            setConnectionStatus("connected");
            connectionStatusRef.current = "connected";
            setLoading(false);
            joiningRef.current = false;
          },
          onLeftMeeting: () => {
            setIsInCall(false);
            setConnectionStatus("disconnected");
            destroyDailyFrame(dailyInstance);
            dailyInstanceRef.current = null;
            cleanupRef.current = null;
            if (onCallEnd) onCallEnd();
          },
          onError: (err) => {
            // Only log unexpected errors (not expected Daily.co errors)
            if (err?.error !== 'network-connection-failed' && err?.error !== 'network-quality-change') {
              console.warn("Daily.co error:", err?.error || err?.message || err);
            }
            setError("Error en la video llamada");
            setConnectionStatus("error");
            connectionStatusRef.current = "error";
            setLoading(false);
            joiningRef.current = false;
            if (onError) onError(err);
          },
          onParticipantJoined: (participant) => {
            setParticipants((prev) => [...prev, participant]);
            if (onParticipantJoined) onParticipantJoined(participant);
          },
          onParticipantLeft: (participant) => {
            setParticipants((prev) =>
              prev.filter((p) => p.session_id !== participant.session_id)
            );
            if (onParticipantLeft) onParticipantLeft(participant);
          },
        });

        // Join room (non-blocking - rely on events)
        // Start join process - don't await it, let events handle connection status
        joinDailyRoom(dailyInstance, tokenData.roomUrl, tokenData.token)
          .catch((joinError) => {
            // Only handle real errors, not timeouts
            if (!joinError?.message?.includes('timeout') && !joinError?.message?.includes('Join timeout')) {
              console.warn("Daily.co join error:", joinError?.message || joinError);
              setError(joinError?.message || "Error al unirse a la video llamada");
              setConnectionStatus("error");
              connectionStatusRef.current = "error";
              setLoading(false);
              joiningRef.current = false;
              if (onError) onError(joinError);
            }
          });
        
        // The "joined-meeting" event will update the connection status
        // Set a fallback timeout in case the event doesn't fire (10 seconds)
        const fallbackTimeout = setTimeout(() => {
          // Check if we're still in connecting state (using ref)
          if (connectionStatusRef.current === "connecting") {
            // If still connecting after 10 seconds, assume we're connected
            // (Daily.co might be connected but event didn't fire)
            setIsInCall(true);
            setConnectionStatus("connected");
            connectionStatusRef.current = "connected";
            setLoading(false);
            joiningRef.current = false;
          }
        }, 10000);

        // Store original cleanup and wrap it to clear timeout
        const originalCleanup = cleanupRef.current;
        cleanupRef.current = () => {
          clearTimeout(fallbackTimeout);
          if (originalCleanup) {
            originalCleanup();
          }
        };

        return true;
      } catch (err) {
        joiningRef.current = false;
        lastRoomIdRef.current = null;
        
        // Handle specific error codes as per documentation
        let errorMsg = "Error al unirse a la llamada";
        
        if (err?.response?.status === 404) {
          errorMsg = "Sala de video no encontrada. Verifica que el ID de la sala sea correcto.";
        } else if (err?.response?.status === 410) {
          errorMsg = "La sala de video ha expirado. Por favor, crea una nueva sala o solicita una nueva invitación.";
        } else if (err?.response?.status === 401) {
          errorMsg = "No autorizado. Por favor, inicia sesión nuevamente.";
        } else if (err?.response?.status === 429) {
          // Silently handle 429 errors (rate limiting)
          errorMsg = "Demasiadas solicitudes. Por favor, espera un momento.";
        } else {
          errorMsg = err?.response?.data?.message || err?.message || errorMsg;
        }

        setError(errorMsg);
        setConnectionStatus("error");
        connectionStatusRef.current = "error";
        setLoading(false);
        if (onError) onError(err);
        return false;
      }
    },
    [roomId, isInCall, onCallEnd, onError, onParticipantJoined, onParticipantLeft]
  );

  /**
   * Leave the video call
   */
  const leaveCall = useCallback(async () => {
    // Clean up event listeners first
    if (cleanupRef.current) {
      try {
        cleanupRef.current();
      } catch (err) {
        // Silently handle cleanup errors
      }
      cleanupRef.current = null;
    }

    // Then leave the room, then destroy the frame
    if (dailyInstanceRef.current) {
      try {
        await leaveDailyRoom(dailyInstanceRef.current);
      } catch (err) {
        // Silently handle leave errors
      } finally {
        destroyDailyFrame(dailyInstanceRef.current);
        dailyInstanceRef.current = null;
      }
    }

    setIsInCall(false);
    setConnectionStatus("disconnected");
    connectionStatusRef.current = "disconnected";
    setToken(null);
    setRoomUrl(null);
    setPermissions(null);
    setParticipants([]);

    if (onCallEnd) onCallEnd();
  }, [onCallEnd]);

  return {
    // State
    loading,
    error,
    isInCall,
    roomUrl,
    token,
    permissions,
    participants,
    connectionStatus,
    containerRef,

    // Methods
    joinCall,
    leaveCall,
  };
};
