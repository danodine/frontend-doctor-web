// src/services/videoCall/videoRoomService.js
// Service for standalone video room management (no appointment required)

import api from "../../utils/axiosInstance";
import { cachedApiCall } from "../../utils/apiCache";
import { parseUTC } from "../../utils/dateUtils";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

/**
 * Create a standalone video room
 * @param {Object} roomData - Room creation data
 * @param {string} roomData.title - Room title (optional)
 * @param {string} roomData.description - Room description (optional)
 * @param {number} roomData.expiresInHours - Expiration in hours (optional, default: 24)
 * @returns {Promise<{id: string, roomName: string, roomUrl: string, title: string, expiresAt: string, createdAt: string}>}
 */
export const createVideoRoom = async (roomData = {}) => {
  try {
    const { data } = await api.post("/video-rooms", {
      title: roomData.title || "Video Consultation",
      description: roomData.description || null,
      expiresInHours: roomData.expiresInHours || 24,
    });

    if (data.status === "success") {
      return data.data.room;
    }

    throw new Error(data.message || "No se pudo crear la sala de video.");
  } catch (error) {
    throw new Error(getUserFacingErrorMessage(error, "Error al crear la sala de video."));
  }
};

/**
 * Get video room information
 * @param {string} roomId - The room ID
 * @returns {Promise<{id: string, roomName: string, roomUrl: string, title: string, expiresAt: string, createdAt: string, createdBy: Object}>}
 */
export const getVideoRoom = async (roomId) => {
  try {
    // Use cached API call to prevent duplicate requests
    const response = await cachedApiCall(api, "get", `/video-rooms/${roomId}`, {}, {
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
      },
    });

    const data = response.data || response;

    if (data.status === "success") {
      return data.data.room;
    }

    throw new Error(data.message || "No se pudo obtener la sala de video.");
  } catch (error) {
    // Silently handle 429 errors (rate limiting)
    if (error?.response?.status === 429) {
      throw error; // Re-throw to let caller handle silently
    }
    throw new Error(getUserFacingErrorMessage(error, "Error al obtener la sala de video."));
  }
};

/**
 * Get video token for joining a room
 * @param {string} roomId - The room ID
 * @returns {Promise<{token: string, roomUrl: string, roomName: string, expiresAt: string, permissions: Object}>}
 */
export const getVideoRoomToken = async (roomId) => {
  try {
    // Don't cache token requests as tokens are user-specific and time-sensitive
    const { data } = await api.get(`/video-rooms/${roomId}/token`, {
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
      },
    });

    if (data.status === "success") {
      return data.data;
    }

    throw new Error(data.message || "No se pudo obtener el token de video.");
  } catch (error) {
    // Silently handle 429 errors (rate limiting)
    if (error?.response?.status === 429) {
      throw error; // Re-throw to let caller handle silently
    }
    throw new Error(getUserFacingErrorMessage(error, "Error al obtener el token de video."));
  }
};

/**
 * Get all video rooms created by the current doctor
 * @param {Object} params - Query parameters
 * @param {number} params.page - Page number (default: 1)
 * @param {number} params.limit - Items per page (default: 10)
 * @param {string} params.status - Filter by status: 'active', 'expired', or 'all' (default: 'active')
 * @returns {Promise<{rooms: Array, results: number, total: number}>}
 */
export const getMyVideoRooms = async (params = {}) => {
  try {
    const { data } = await api.get("/video-rooms", {
      params: {
        page: params.page || 1,
        limit: params.limit || 10,
        status: params.status || "active",
      },
    });

    if (data.status === "success") {
      return {
        rooms: data.data.rooms || [],
        results: data.results || 0,
        total: data.total || 0,
      };
    }

    throw new Error(data.message || "No se pudieron obtener las salas de video.");
  } catch (error) {
    throw new Error(getUserFacingErrorMessage(error, "Error al obtener las salas de video."));
  }
};

/**
 * Delete/end a video room
 * @param {string} roomId - The room ID
 * @returns {Promise<void>}
 */
export const deleteVideoRoom = async (roomId) => {
  try {
    const { data } = await api.delete(`/video-rooms/${roomId}`);

    if (data.status === "success") {
      return;
    }

    throw new Error(data.message || "No se pudo eliminar la sala de video.");
  } catch (error) {
    throw new Error(getUserFacingErrorMessage(error, "Error al eliminar la sala de video."));
  }
};

/**
 * Check if a video room is expired
 * @param {Object} room - The room object
 * @returns {boolean}
 */
export const isVideoRoomExpired = (room) => {
  if (!room?.expiresAt) return true;
  return parseUTC(room.expiresAt) < new Date();
};
