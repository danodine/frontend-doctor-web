// src/redux/slices/secretarySlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../utils/axiosInstance";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

/** GET /api/secretaries/me - current secretary profile (with linked doctors and clinics). */
export const fetchSecretaryMe = createAsyncThunk(
  "secretary/fetchMe",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/secretaries/me");
      return data?.data?.secretary ?? data?.secretary ?? data?.data ?? data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo cargar el perfil."));
    }
  }
);

/** PATCH /api/secretaries/me - update fullName, phone, permissions. */
export const updateSecretaryProfile = createAsyncThunk(
  "secretary/updateProfile",
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await api.patch("/secretaries/me", payload);
      api.clearCache?.("/secretaries/me");
      return data?.data?.secretary ?? data?.secretary ?? data?.data ?? data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo actualizar el perfil."));
    }
  }
);

const MAX_PROFILE_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** PATCH /api/secretaries/me with multipart/form-data (photo). */
export const uploadSecretaryProfilePhoto = createAsyncThunk(
  "secretary/uploadProfilePhoto",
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
      const { data } = await api.patch("/secretaries/me", formData);
      api.clearCache?.("/secretaries/me");
      return data?.data?.secretary ?? data?.secretary ?? data?.data ?? data;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo subir la foto."));
    }
  }
);

const initialState = {
  me: null,
  loading: false,
  saving: false,
  error: null,
};

const secretarySlice = createSlice({
  name: "secretary",
  initialState,
  reducers: {
    clearSecretaryError: (s) => {
      s.error = null;
    },
  },
  extraReducers: (b) => {
    b
      .addCase(fetchSecretaryMe.pending, (s) => {
        s.loading = true;
        s.error = null;
      })
      .addCase(fetchSecretaryMe.fulfilled, (s, a) => {
        s.loading = false;
        s.me = a.payload ?? s.me;
      })
      .addCase(fetchSecretaryMe.rejected, (s, a) => {
        s.loading = false;
        s.error = a.payload ?? "Error al cargar el perfil";
      })
      .addCase(updateSecretaryProfile.pending, (s) => {
        s.saving = true;
        s.error = null;
      })
      .addCase(updateSecretaryProfile.fulfilled, (s, a) => {
        s.saving = false;
        s.me = a.payload ?? s.me;
      })
      .addCase(updateSecretaryProfile.rejected, (s, a) => {
        s.saving = false;
        s.error = a.payload ?? "Error al actualizar el perfil";
      })
      .addCase(uploadSecretaryProfilePhoto.fulfilled, (s, a) => {
        if (a.payload) s.me = a.payload;
      });
  },
});

export const { clearSecretaryError } = secretarySlice.actions;
export default secretarySlice.reducer;
