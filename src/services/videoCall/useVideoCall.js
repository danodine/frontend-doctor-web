// src/services/videoCall/useVideoCall.js
// React hook for managing video calls

import { useState, useEffect, useRef, useCallback } from "react";
import { createVideoRoom, getVideoToken, deleteVideoRoom } from "./videoCallService";
import {
  createDailyFrame,
  joinDailyRoom,
  leaveDailyRoom,
  destroyDailyFrame,
  setupDailyEventListeners,
} from "./dailyService";

/**
 * Custom hook for managing video calls
 * @param {string} appointmentId - The appointment ID
 * @param {Object} options - Options for the hook
 * @returns {Object} Video call state and methods
 */
export const useVideoCall = (appointmentId, options = {}) => {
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
  const [participants, setParticipants] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("disconnected"); // disconnected, connecting, connected, error

  const dailyInstanceRef = useRef(null);
  const containerRef = useRef(null);
  const cleanupRef = useRef(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current();
      }
      if (dailyInstanceRef.current) {
        leaveDailyRoom(dailyInstanceRef.current).catch(() => {});
        destroyDailyFrame(dailyInstanceRef.current);
      }
    };
  }, []);

  /**
   * Create a video room for the appointment
   */
  const createRoom = useCallback(async () => {
    if (!appointmentId) {
      setError("ID de cita no válido");
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      const roomData = await createVideoRoom(appointmentId);
      setRoomUrl(roomData.roomUrl);
      return roomData;
    } catch (err) {
      const errorMsg = err.message || "Error al crear la sala de video";
      setError(errorMsg);
      if (onError) onError(err);
      return null;
    } finally {
      setLoading(false);
    }
  }, [appointmentId, onError]);

  /**
   * Get video token and join the call
   */
  const joinCall = useCallback(async (containerElement = null) => {
    if (!appointmentId) {
      setError("ID de cita no válido");
      return false;
    }

    setLoading(true);
    setError(null);
    setConnectionStatus("connecting");

    try {
      // Get token
      const tokenData = await getVideoToken(appointmentId);
      setToken(tokenData.token);
      setRoomUrl(tokenData.roomUrl);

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
          borderRadius: "8px",
        },
      });

      dailyInstanceRef.current = dailyInstance;

      // Set up event listeners
      cleanupRef.current = setupDailyEventListeners(dailyInstance, {
        onLeftMeeting: () => {
          setIsInCall(false);
          setConnectionStatus("disconnected");
          destroyDailyFrame(dailyInstance);
          dailyInstanceRef.current = null;
          cleanupRef.current = null;
          if (onCallEnd) onCallEnd();
        },
        onError: (err) => {
          console.error("Daily.co error:", err);
          setError("Error en la video llamada");
          setConnectionStatus("error");
          if (onError) onError(err);
        },
        onParticipantJoined: (participant) => {
          setParticipants((prev) => [...prev, participant]);
          if (onParticipantJoined) onParticipantJoined(participant);
        },
        onParticipantLeft: (participant) => {
          setParticipants((prev) => prev.filter((p) => p.session_id !== participant.session_id));
          if (onParticipantLeft) onParticipantLeft(participant);
        },
      });

      // Join room
      await joinDailyRoom(dailyInstance, tokenData.roomUrl, tokenData.token);

      setIsInCall(true);
      setConnectionStatus("connected");
      setLoading(false);

      return true;
    } catch (err) {
      const errorMsg = err.message || "Error al unirse a la llamada";
      setError(errorMsg);
      setConnectionStatus("error");
      setLoading(false);
      if (onError) onError(err);
      return false;
    }
  }, [appointmentId, onCallEnd, onError, onParticipantJoined, onParticipantLeft]);

  /**
   * Leave the video call
   */
  const leaveCall = useCallback(async () => {
    if (dailyInstanceRef.current) {
      await leaveDailyRoom(dailyInstanceRef.current);
      destroyDailyFrame(dailyInstanceRef.current);
      dailyInstanceRef.current = null;
    }

    setIsInCall(false);
    setConnectionStatus("disconnected");
    setToken(null);
    setRoomUrl(null);
    setParticipants([]);

    if (onCallEnd) onCallEnd();
  }, [onCallEnd]);

  /**
   * Delete/end the video room (doctor/secretary only)
   */
  const endRoom = useCallback(async () => {
    if (!appointmentId) {
      setError("ID de cita no válido");
      return false;
    }

    setLoading(true);
    setError(null);

    try {
      // Leave/destroy the local Daily frame FIRST. Deleting the room server-side
      // while still connected makes Daily fire an "error" event at the joined
      // participant, which surfaced as a spurious "Error en la video llamada".
      // Tearing down locally first (without firing onCallEnd yet) avoids that.
      if (dailyInstanceRef.current) {
        await leaveDailyRoom(dailyInstanceRef.current);
        destroyDailyFrame(dailyInstanceRef.current);
        dailyInstanceRef.current = null;
      }
      setIsInCall(false);
      setConnectionStatus("disconnected");
      setParticipants([]);

      await deleteVideoRoom(appointmentId);

      setToken(null);
      setRoomUrl(null);
      if (onCallEnd) onCallEnd();
      return true;
    } catch (err) {
      const errorMsg = err.message || "Error al finalizar la sala";
      setError(errorMsg);
      if (onError) onError(err);
      return false;
    } finally {
      setLoading(false);
    }
  }, [appointmentId, onCallEnd, onError]);

  /**
   * Start a video call (creates room if needed, then joins)
   */
  const startCall = useCallback(async (containerElement = null) => {
    // First ensure room exists
    let roomData = null;
    if (!roomUrl) {
      roomData = await createRoom();
      if (!roomData) {
        return false;
      }
    }

    // Then join the call
    return await joinCall(containerElement);
  }, [roomUrl, createRoom, joinCall]);

  return {
    // State
    loading,
    error,
    isInCall,
    roomUrl,
    token,
    participants,
    connectionStatus,
    containerRef,

    // Methods
    createRoom,
    joinCall,
    leaveCall,
    endRoom,
    startCall,
  };
};
