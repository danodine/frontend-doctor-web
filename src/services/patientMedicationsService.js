// src/services/patientMedicationsService.js
// Patient medications / prescriptions – see Documentation/PATIENT_MEDICATIONS_API.md

import api from "../utils/axiosInstance";

/**
 * List medications for a patient.
 * @param {string} patientId
 * @param {{ page?: number, limit?: number, status?: 'active'|'completed'|'discontinued', doctor?: string }} params
 * @returns {Promise<{ medications: Array, results?: number, total?: number }>}
 */
export async function listMedications(patientId, params = {}) {
  const { data } = await api.get(`/patient-medications/${patientId}`, { params });
  const payload = data?.data || data;
  const medications = payload?.medications ?? [];
  return {
    medications: Array.isArray(medications) ? medications : [],
    results: payload?.results ?? data?.results,
    total: payload?.total ?? data?.total,
  };
}

/**
 * Get a single medication.
 * @param {string} medicationId
 * @returns {Promise<Object>}
 */
export async function getMedication(medicationId) {
  const { data } = await api.get(`/patient-medications/entry/${medicationId}`);
  return data?.data?.medication ?? data?.medication ?? data?.data ?? data;
}

/**
 * Get version history for a medication.
 * @param {string} medicationId
 * @returns {Promise<{ versions: Array }>}
 */
export async function getMedicationVersions(medicationId) {
  const { data } = await api.get(`/patient-medications/entry/${medicationId}/versions`);
  const payload = data?.data || data;
  const versions = payload?.versions ?? [];
  return { versions: Array.isArray(versions) ? versions : [] };
}

/**
 * Create a medication (doctor only).
 * @param {Object} payload
 * @param {string} payload.patientId - Required
 * @param {string} payload.medicationName - Required
 * @param {string} [payload.dosage]
 * @param {string} [payload.frequency]
 * @param {string} [payload.route] - oral|topical|sublingual|injection|inhalation|other
 * @param {string} [payload.startDate] - ISO date
 * @param {string} [payload.endDate] - ISO date
 * @param {string} [payload.instructions]
 * @param {string} [payload.status] - active|completed|discontinued
 * @returns {Promise<Object>} Created medication
 */
export async function createMedication(payload) {
  const { data } = await api.post("/patient-medications", payload);
  return data?.data?.medication ?? data?.medication ?? data?.data ?? data;
}

/**
 * Update a medication (doctor only).
 * @param {string} medicationId
 * @param {Object} updateData - medicationName, dosage, frequency, route, startDate, endDate, instructions, status; optional reason
 * @returns {Promise<Object>} Updated medication
 */
export async function updateMedication(medicationId, updateData) {
  const { data } = await api.patch(`/patient-medications/entry/${medicationId}`, updateData);
  return data?.data?.medication ?? data?.medication ?? data?.data ?? data;
}

/**
 * Delete (soft) a medication (doctor only).
 * @param {string} medicationId
 * @param {string} [reason]
 */
export async function deleteMedication(medicationId, reason) {
  await api.delete(`/patient-medications/entry/${medicationId}`, {
    data: reason != null ? { reason } : undefined,
  });
}
