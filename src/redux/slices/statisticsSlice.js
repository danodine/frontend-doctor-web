// src/redux/slices/statisticsSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../utils/axiosInstance";
import { getUserType } from "../../utils/tokenStorage";

// Fetch statistics for doctors
export const fetchDoctorStatistics = createAsyncThunk(
  "statistics/fetchDoctor",
  async ({ startDate, endDate } = {}, { rejectWithValue, getState }) => {
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const { data } = await api.get("/statistics/doctors/me", { params });
      return data?.data?.statistics || data?.statistics || data?.data || data;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudieron cargar las estadísticas"
      );
    }
  }
);

// Fetch statistics for secretaries
export const fetchSecretaryStatistics = createAsyncThunk(
  "statistics/fetchSecretary",
  async ({ startDate, endDate } = {}, { rejectWithValue }) => {
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const { data } = await api.get("/statistics/secretaries/me", { params });
      return data?.data?.statistics || data?.statistics || data?.data || data;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudieron cargar las estadísticas"
      );
    }
  }
);

// Fetch statistics for patients
export const fetchPatientStatistics = createAsyncThunk(
  "statistics/fetchPatient",
  async ({ startDate, endDate } = {}, { rejectWithValue }) => {
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const { data } = await api.get("/statistics/patients/me", { params });
      return data?.data?.statistics || data?.statistics || data?.data || data;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudieron cargar las estadísticas"
      );
    }
  }
);

// Fetch statistics for clinics
export const fetchClinicStatistics = createAsyncThunk(
  "statistics/fetchClinic",
  async ({ startDate, endDate } = {}, { rejectWithValue }) => {
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const { data } = await api.get("/statistics/clinics/me", { params });
      return data?.data?.statistics || data?.statistics || data?.data || data;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudieron cargar las estadísticas"
      );
    }
  }
);

const initialState = {
  doctorStats: null,
  secretaryStats: null,
  patientStats: null,
  clinicStats: null,
  loading: false,
  error: null,
  lastFetch: null,
};

const statisticsSlice = createSlice({
  name: "statistics",
  initialState,
  reducers: {
    clearStatistics: (state) => {
      state.doctorStats = null;
      state.secretaryStats = null;
      state.patientStats = null;
      state.clinicStats = null;
      state.error = null;
      state.lastFetch = null;
    },
  },
  extraReducers: (builder) => {
    // Doctor statistics
    builder
      .addCase(fetchDoctorStatistics.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDoctorStatistics.fulfilled, (state, action) => {
        state.loading = false;
        state.doctorStats = action.payload;
        state.lastFetch = new Date().toISOString();
      })
      .addCase(fetchDoctorStatistics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Secretary statistics
    builder
      .addCase(fetchSecretaryStatistics.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSecretaryStatistics.fulfilled, (state, action) => {
        state.loading = false;
        state.secretaryStats = action.payload;
        state.lastFetch = new Date().toISOString();
      })
      .addCase(fetchSecretaryStatistics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Patient statistics
    builder
      .addCase(fetchPatientStatistics.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPatientStatistics.fulfilled, (state, action) => {
        state.loading = false;
        state.patientStats = action.payload;
        state.lastFetch = new Date().toISOString();
      })
      .addCase(fetchPatientStatistics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Clinic statistics
    builder
      .addCase(fetchClinicStatistics.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchClinicStatistics.fulfilled, (state, action) => {
        state.loading = false;
        state.clinicStats = action.payload;
        state.lastFetch = new Date().toISOString();
      })
      .addCase(fetchClinicStatistics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearStatistics } = statisticsSlice.actions;
export default statisticsSlice.reducer;
