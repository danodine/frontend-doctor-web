// src/redux/slices/doctorSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../utils/axiosInstance";
import { devDelay } from "../../utils/devDelay";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

// fetch the logged-in user (doctor) profile
export const fetchDoctorMe = createAsyncThunk(
  "doctor/fetchMe",
  async (_, { rejectWithValue }) => {
    try {
      await devDelay();
      const { data } = await api.get("/doctors/me");
      return data?.data?.doctor || data?.doctor || data?.data?.user || data?.user || data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo cargar el perfil."));
    }
  }
);

export const updateDoctorProfile = createAsyncThunk(
  "doctor/updateProfile",
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await api.patch("/doctors/me", payload);
      api.clearCache?.("/doctors/me");
      return data?.data?.doctor || data?.doctor || data?.data?.user || data?.user || data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo actualizar el perfil."));
    }
  }
);

const MAX_PROFILE_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Upload profile picture (multipart/form-data). File must be image, max 5 MB. */
export const uploadDoctorProfilePhoto = createAsyncThunk(
  "doctor/uploadProfilePhoto",
  async (file, { rejectWithValue }) => {
    if (!file || !(file instanceof File)) {
      return rejectWithValue("Selecciona una imagen.");
    }
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      return rejectWithValue("Formato no válido. Usa JPEG, PNG o WebP.");
    }
    if (file.size > MAX_PROFILE_PHOTO_SIZE) {
      return rejectWithValue("La imagen no debe superar 5 MB.");
    }
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const { data } = await api.patch("/doctors/me", formData);
      api.clearCache?.("/doctors/me");
      return data?.data?.doctor || data?.doctor || data?.data?.user || data?.user || data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo subir la foto."));
    }
  }
);

export const fetchPatients = createAsyncThunk(
  "doctor/fetchPatients",
  async ({ page = 1, limit = 100, sort = "-createdAt" } = {}, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/doctors/me/patients", {
        params: { page, limit, sort },
      });
      const patients = data?.data?.patients || data?.patients || [];
      return Array.isArray(patients) ? patients : [];
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudieron cargar los pacientes."));
    }
  }
);

export const fetchClinics = createAsyncThunk(
  "doctor/fetchClinics",
  async (_, { rejectWithValue }) => {
    try {
      await devDelay();
      const { data } = await api.get("/doctors/me/clinics");
      const clinics = data?.data?.clinics || data?.clinics || [];
      return Array.isArray(clinics) ? clinics : [];
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudieron cargar las clínicas."));
    }
  }
);

export const linkClinic = createAsyncThunk(
  "doctor/linkClinic",
  async (payload, { rejectWithValue }) => {
    try {
      // If payload is a string, it's a clinicId (linking existing clinic)
      // If payload is an object, it's clinic data (creating new clinic)
      const requestBody = typeof payload === "string" 
        ? { clinicId: payload }
        : payload;
      
      const { data } = await api.post("/doctors/me/clinics", requestBody);
      return data?.data?.clinic || data?.clinic || data?.data || data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo vincular la clínica."));
    }
  }
);

export const unlinkClinic = createAsyncThunk(
  "doctor/unlinkClinic",
  async (clinicId, { rejectWithValue }) => {
    try {
      await api.delete(`/doctors/me/clinics/${clinicId}`);
      return clinicId;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo desvincular la clínica."));
    }
  }
);

/** Update clinic (allowed only if current doctor is createdByDoctor). Body: { name?, phone?, address? }. */
export const updateClinic = createAsyncThunk(
  "doctor/updateClinic",
  async ({ clinicId, body }, { rejectWithValue }) => {
    try {
      const { data } = await api.patch(`/doctors/me/clinics/${clinicId}`, body);
      return data?.data?.clinic || data?.clinic || data?.data || data;
    } catch (err) {
      if (err?.response?.data?.clinic?.onlyCreatorCanEdit) {
        return rejectWithValue(err.response.data.clinic.onlyCreatorCanEdit);
      }
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo actualizar la clínica."));
    }
  }
);

export const fetchSecretaries = createAsyncThunk(
  "doctor/fetchSecretaries",
  async (_, { rejectWithValue }) => {
    try {
      await devDelay();
      const { data } = await api.get("/doctors/me/secretaries");
      const secretaries = data?.data?.secretaries || data?.secretaries || [];
      return Array.isArray(secretaries) ? secretaries : [];
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudieron cargar las secretarias."));
    }
  }
);

export const linkSecretary = createAsyncThunk(
  "doctor/linkSecretary",
  async (payload, { rejectWithValue }) => {
    try {
      // Payload can be email (string) or { email: string } or { secretaryId: string }
      const requestBody = typeof payload === "string" 
        ? { email: payload }
        : payload;
      
      const { data } = await api.post("/doctors/me/secretaries", requestBody);
      return data?.data?.secretary || data?.secretary || data?.data || data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo vincular la secretaria."));
    }
  }
);

export const unlinkSecretary = createAsyncThunk(
  "doctor/unlinkSecretary",
  async (secretaryId, { rejectWithValue }) => {
    try {
      await api.delete(`/doctors/me/secretaries/${secretaryId}`);
      return secretaryId;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo desvincular la secretaria."));
    }
  }
);

const extractLocations = (user) => {
  const slots = user?.profile?.availability || [];
  const all = [];
  for (const d of slots) {
    for (const t of (d?.timeSlots || [])) {
      if (t?.location) all.push(String(t.location));
    }
  }
  return Array.from(new Set(all));
};

const initialState = {
  me: null,
  locations: [],
  patients: [],
  patientsLoading: false,
  patientsError: null,
  clinics: [],
  clinicsLoading: false,
  clinicsError: null,
  secretaries: [],
  secretariesLoading: false,
  secretariesError: null,
  loading: false,
  saving: false,
  error: null,
};

const doctorSlice = createSlice({
  name: "doctor",
  initialState,
  reducers: {
    clearDoctorError: (s) => { s.error = null; },
    /** Reset doctor state (e.g. on logout) so the next user doesn't see previous user's data. */
    resetDoctorState: () => initialState,
  },
  extraReducers: (b) => {
    b
      .addCase(fetchDoctorMe.pending, (s) => { s.loading = true; s.error = null; })
      .addCase(fetchDoctorMe.fulfilled, (s, a) => {
        s.loading = false;
        s.me = a.payload || null;
        s.locations = extractLocations(s.me);
      })
      .addCase(fetchDoctorMe.rejected, (s, a) => {
        s.loading = false;
        s.error = a.payload || "Error al cargar el perfil";
      })
      .addCase(updateDoctorProfile.pending, (s) => {
        s.saving = true;
        s.error = null;
      })
      .addCase(updateDoctorProfile.fulfilled, (s, a) => {
        s.saving = false;
        s.me = a.payload || s.me;
        s.locations = extractLocations(s.me);
      })
      .addCase(updateDoctorProfile.rejected, (s, a) => {
        s.saving = false;
        s.error = a.payload || "Error al actualizar el perfil";
      })
      .addCase(uploadDoctorProfilePhoto.fulfilled, (s, a) => {
        if (a.payload) s.me = a.payload;
      })
      .addCase(fetchPatients.pending, (s) => {
        s.patientsLoading = true;
        s.patientsError = null;
      })
      .addCase(fetchPatients.fulfilled, (s, a) => {
        s.patientsLoading = false;
        s.patients = a.payload || [];
      })
      .addCase(fetchPatients.rejected, (s, a) => {
        s.patientsLoading = false;
        s.patientsError = a.payload || "Error al cargar los pacientes";
      })
      .addCase(fetchClinics.pending, (s) => {
        s.clinicsLoading = true;
        s.clinicsError = null;
      })
      .addCase(fetchClinics.fulfilled, (s, a) => {
        s.clinicsLoading = false;
        s.clinics = a.payload || [];
      })
      .addCase(fetchClinics.rejected, (s, a) => {
        s.clinicsLoading = false;
        s.clinicsError = a.payload || "Error al cargar las clínicas";
      })
      .addCase(linkClinic.fulfilled, (s, a) => {
        const clinic = a.payload;
        if (clinic && !s.clinics.find((c) => c._id === clinic._id)) {
          s.clinics = [...s.clinics, clinic];
        }
      })
      .addCase(unlinkClinic.fulfilled, (s, a) => {
        const clinicId = a.payload;
        s.clinics = s.clinics.filter((c) => c._id !== clinicId);
      })
      .addCase(updateClinic.fulfilled, (s, a) => {
        const clinicId = a.meta?.arg?.clinicId;
        const payload = a.payload;
        if (!clinicId) return;
        const idx = s.clinics.findIndex((c) => c._id === clinicId);
        if (idx < 0) return;
        const existing = s.clinics[idx];
        const updated = {
          ...existing,
          ...(payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}),
          _id: existing._id,
        };
        s.clinics = s.clinics.slice(0, idx).concat(updated, s.clinics.slice(idx + 1));
      })
      .addCase(fetchSecretaries.pending, (s) => {
        s.secretariesLoading = true;
        s.secretariesError = null;
      })
      .addCase(fetchSecretaries.fulfilled, (s, a) => {
        s.secretariesLoading = false;
        s.secretaries = a.payload || [];
      })
      .addCase(fetchSecretaries.rejected, (s, a) => {
        s.secretariesLoading = false;
        s.secretariesError = a.payload || "Error al cargar las secretarias";
      })
      .addCase(linkSecretary.fulfilled, (s, a) => {
        const secretary = a.payload;
        if (secretary && !s.secretaries.find((sec) => sec._id === secretary._id)) {
          s.secretaries = [...s.secretaries, secretary];
        }
      })
      .addCase(unlinkSecretary.fulfilled, (s, a) => {
        const secretaryId = a.payload;
        s.secretaries = s.secretaries.filter((sec) => sec._id !== secretaryId);
      });
  },
});

export const { clearDoctorError, resetDoctorState } = doctorSlice.actions;
export default doctorSlice.reducer;
