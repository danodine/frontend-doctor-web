// src/services/patientHistoryService.js
import api from '../utils/axiosInstance';

export const patientHistoryService = {
  // Get patient history
  async getHistory(patientId, params = {}) {
    const { data } = await api.get(`/patient-history/${patientId}`, { params });
    return data?.data || data;
  },

  // Search history
  async searchHistory(patientId, query) {
    const { data } = await api.get(`/patient-history/${patientId}/search`, {
      params: { q: query },
    });
    return data?.data || data;
  },

  // Get single entry
  async getEntry(entryId) {
    const { data } = await api.get(`/patient-history/entry/${entryId}`);
    return data?.data || data;
  },

  // Create entry
  async createEntry(entryData) {
    const { data } = await api.post('/patient-history', entryData);
    return data?.data || data;
  },

  // Update entry
  async updateEntry(entryId, updateData) {
    const { data } = await api.patch(`/patient-history/entry/${entryId}`, updateData);
    return data?.data || data;
  },

  // Delete entry
  async deleteEntry(entryId, reason) {
    const { data } = await api.delete(`/patient-history/entry/${entryId}`, {
      data: { reason },
    });
    return data;
  },

  // Get version history
  async getVersions(entryId) {
    const { data } = await api.get(`/patient-history/entry/${entryId}/versions`);
    return data?.data || data;
  },

  // Get specific version
  async getVersion(entryId, version) {
    const { data } = await api.get(`/patient-history/entry/${entryId}/versions/${version}`);
    return data?.data || data;
  },

  // Export entry to PDF
  async exportEntryPDF(entryId) {
    const response = await api.get(`/patient-history/entry/${entryId}/export-pdf`, {
      responseType: 'blob',
    });
    return response.data;
  },

  // Export history to PDF
  async exportHistoryPDF(patientId, params = {}) {
    const response = await api.get(`/patient-history/${patientId}/export-pdf`, {
      params,
      responseType: 'blob',
    });
    return response.data;
  },
};

export const historyTemplateService = {
  // Get templates
  async getTemplates(params = {}) {
    const { data } = await api.get('/history-templates', { params });
    return data?.data || data;
  },

  // Search templates
  async searchTemplates(query) {
    const { data } = await api.get('/history-templates/search', {
      params: { q: query },
    });
    return data?.data || data;
  },

  // Get single template
  async getTemplate(templateId) {
    const { data } = await api.get(`/history-templates/${templateId}`);
    return data?.data || data;
  },

  // Create template
  async createTemplate(templateData) {
    const { data } = await api.post('/history-templates', templateData);
    return data?.data || data;
  },

  // Update template
  async updateTemplate(templateId, updateData) {
    const { data } = await api.patch(`/history-templates/${templateId}`, updateData);
    return data?.data || data;
  },

  // Delete template
  async deleteTemplate(templateId) {
    const { data } = await api.delete(`/history-templates/${templateId}`);
    return data;
  },
};
