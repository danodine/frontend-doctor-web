// src/services/videoCall/scheduledVideoCallService.js
// Service for scheduled video calls (record of past and upcoming, separate from appointment types)

import api from "../../utils/axiosInstance";
import { parseUTC } from "../../utils/dateUtils";

/**
 * Backend list response: { status: "success", data: { scheduledVideoCalls: [...] } } or
 * { status: "success", data: { upcoming: [], past: [] } }.
 * Create response: { status: "success", data: { scheduledVideoCall: { ... } } } (201).
 */

/**
 * Fetch scheduled video calls (upcoming and past) for the current user.
 * Supports both list shape (data.scheduledVideoCalls) and split shape (data.upcoming/past).
 * @returns {Promise<{ upcoming: Array, past: Array }>}
 */
export const getScheduledVideoCalls = async () => {
  try {
    const { data } = await api.get("/scheduled-video-calls", {
      params: { limit: 500, sort: "-scheduledStart" },
      cacheTTL: 60000,
    });
    if (data?.status !== "success" || !data?.data) return { upcoming: [], past: [] };
    const d = data.data;
    if (Array.isArray(d.upcoming) && Array.isArray(d.past))
      return { upcoming: d.upcoming, past: d.past };
    const list = Array.isArray(d.scheduledVideoCalls) ? d.scheduledVideoCalls : [];
    const upcoming = [];
    const past = [];
    for (const call of list) {
      const start = call.scheduledStart ? parseUTC(call.scheduledStart).getTime() : 0;
      if (start >= Date.now()) upcoming.push(call);
      else past.push(call);
    }
    return { upcoming, past };
  } catch (err) {
    const status = err?.response?.status;
    if (status === 404 || status === 501) return { upcoming: [], past: [] };
    throw err;
  }
};

/**
 * Fetch scheduled video calls in a date range (for calendar display).
 * @param {{ from: string, to: string, doctorId?: string }} params - from/to ISO dates; doctorId for secretary filter
 * @returns {Promise<Array>}
 */
export const getScheduledVideoCallsInRange = async (params = {}) => {
  try {
    const { data } = await api.get("/scheduled-video-calls", {
      params: {
        from: params.from,
        to: params.to,
        doctorId: params.doctorId || undefined,
        limit: 500,
        sort: "scheduledStart",
      },
      cacheTTL: 0, // always fresh for calendar
    });
    if (data?.status !== "success") return [];
    const d = data.data;
    if (Array.isArray(d)) return d;
    if (d && Array.isArray(d.scheduledVideoCalls)) return d.scheduledVideoCalls;
    if (data && Array.isArray(data.scheduledVideoCalls)) return data.scheduledVideoCalls;
    return [];
  } catch (err) {
    const status = err?.response?.status;
    if (status === 404 || status === 501) return [];
    throw err;
  }
};

/**
 * Create a scheduled video call.
 * @param {Object} payload
 * @param {string} [payload.patient] - Patient ID (use patient OR guestPatient, not both)
 * @param {string|{ fullName: string, phone: string, email?: string, documentId?: string, birthDate?: string }} [payload.guestPatient] - Guest patient ID or inline object (fullName + phone required; email, documentId, birthDate optional)
 * @param {string} payload.scheduledStart - ISO 8601
 * @param {string} payload.scheduledEnd - ISO 8601
 * @param {string} [payload.doctor] - Required when caller is secretary
 * @param {string} [payload.clinic]
 * @param {string} [payload.title]
 * @param {string} [payload.notes]
 * @returns {Promise<{ scheduledVideoCall: Object }>}
 */
export const createScheduledVideoCall = async (payload) => {
  const body = {
    scheduledStart: payload.scheduledStart,
    scheduledEnd: payload.scheduledEnd,
    doctor: payload.doctor || undefined,
    clinic: payload.clinic || undefined,
    title: payload.title || undefined,
    notes: payload.notes || undefined,
  };
  if (payload.patient) {
    body.patient = payload.patient;
  } else if (payload.guestPatient != null) {
    body.guestPatient = payload.guestPatient; // string (ID) or inline { fullName, phone, email?, documentId?, birthDate? }
  }
  const { data } = await api.post("/scheduled-video-calls", body);
  if (data?.status === "success" && data?.data?.scheduledVideoCall) {
    api.clearCache?.("/scheduled-video-calls");
    return data.data;
  }
  throw new Error(data?.message || "Failed to create scheduled video call");
};

/**
 * Update a scheduled video call.
 * @param {string} id - Scheduled video call ID
 * @param {Object} payload - Fields to update: scheduledStart, scheduledEnd, title, notes, status, etc.
 * @returns {Promise<{ scheduledVideoCall: Object }>}
 */
export const updateScheduledVideoCall = async (id, payload) => {
  if (!id) throw new Error("Scheduled video call ID required");
  const { data } = await api.patch(`/scheduled-video-calls/${id}`, payload);
  if (data?.status === "success" && data?.data?.scheduledVideoCall) {
    api.clearCache?.("/scheduled-video-calls");
    return data.data;
  }
  throw new Error(data?.message || "Failed to update scheduled video call");
};

/**
 * Delete a scheduled video call.
 * @param {string} id - Scheduled video call ID
 */
export const deleteScheduledVideoCall = async (id) => {
  if (!id) throw new Error("Scheduled video call ID required");
  await api.delete(`/scheduled-video-calls/${id}`);
  api.clearCache?.("/scheduled-video-calls");
};
