// src/services/videoCall/videoCallService.js
// Service for interacting with backend video call endpoints

import api from "../../utils/axiosInstance";
import { parseUTC } from "../../utils/dateUtils";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

/**
 * Create a video room for an appointment
 * @param {string} appointmentId - The appointment ID
 * @returns {Promise<{roomUrl: string, roomName: string, expiresAt: string}>}
 */
export const createVideoRoom = async (appointmentId) => {
  try {
    const { data } = await api.post(`/appointments/${appointmentId}/video-room`);
    
    if (data.status === "success") {
      return data.data;
    }
    
    throw new Error(data.message || "No se pudo crear la sala de video.");
  } catch (error) {
    throw new Error(getUserFacingErrorMessage(error, "Error al crear la sala de video."));
  }
};

/**
 * Get a video token for joining a room
 * @param {string} appointmentId - The appointment ID
 * @returns {Promise<{token: string, roomUrl: string, roomName: string, expiresAt: string}>}
 */
export const getVideoToken = async (appointmentId) => {
  try {
    const { data } = await api.get(`/appointments/${appointmentId}/video-token`);
    
    if (data.status === "success") {
      return data.data;
    }
    
    throw new Error(data.message || "No se pudo obtener el token de video.");
  } catch (error) {
    throw new Error(getUserFacingErrorMessage(error, "Error al obtener el token de video."));
  }
};

/**
 * Delete/end a video room
 * @param {string} appointmentId - The appointment ID
 * @returns {Promise<void>}
 */
export const deleteVideoRoom = async (appointmentId) => {
  try {
    const { data } = await api.delete(`/appointments/${appointmentId}/video-room`);
    
    if (data.status === "success") {
      return;
    }
    
    throw new Error(data.message || "No se pudo eliminar la sala de video.");
  } catch (error) {
    throw new Error(getUserFacingErrorMessage(error, "Error al eliminar la sala de video."));
  }
};

/**
 * Check if a video room exists for an appointment
 * This is done by checking if the appointment has videoRoom data
 * @param {Object} appointment - The appointment object
 * @returns {boolean}
 */
export const hasVideoRoom = (appointment) => {
  return !!(appointment?.videoRoom?.roomUrl);
};

/**
 * Check if video room is expired
 * @param {Object} appointment - The appointment object
 * @returns {boolean}
 */
export const isVideoRoomExpired = (appointment) => {
  if (!appointment?.videoRoom?.expiresAt) return true;
  return parseUTC(appointment.videoRoom.expiresAt) < new Date();
};
