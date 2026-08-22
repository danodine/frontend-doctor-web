// src/redux/slices/adminSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import axiosInstance from "../../utils/axiosInstance";
import {
  setAdminToken,
  removeAdminToken,
  setAdminRefreshToken,
  getAdminRefreshToken,
  removeAdminRefreshToken,
} from "../../utils/tokenStorage";
import { BASE_URL } from "../../../config";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

// Admin login
export const loginAdmin = createAsyncThunk(
  "admin/loginAdmin",
  async ({ email, password }, { rejectWithValue, dispatch }) => {
    try {
      const { data } = await axios.post(`${BASE_URL}/api/auth/admin/login`, {
        email,
        password,
      });

      const token = data?.token;
      const userType = "admin";

      if (token) {
        setAdminToken(token);
        if (data?.refreshToken) setAdminRefreshToken(data.refreshToken);
      }

      const admin = await dispatch(fetchAdminMe()).unwrap();
      return { token, admin, userType };
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo iniciar sesión. Verifica tus credenciales.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Fetch admin profile
export const fetchAdminMe = createAsyncThunk(
  "admin/fetchAdminMe",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admins/me");
      return data?.data?.admin || data?.admin || data;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo cargar el perfil del administrador.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Fetch pending verifications
export const fetchPendingVerifications = createAsyncThunk(
  "admin/fetchPendingVerifications",
  async (status, { rejectWithValue }) => {
    try {
      // status: undefined/'pending' (default), 'rejected', or 'all'.
      const q = status && status !== "pending" ? `?status=${status}` : "";
      const { data } = await axiosInstance.get(`/admin/doctors/pending-verification${q}`);
      return data?.data?.doctors || data?.doctors || [];
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron cargar las verificaciones pendientes.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Full doctor detail (all fields the Doctor model has, including embedded documents[])
export const fetchDoctorDetail = createAsyncThunk(
  "admin/fetchDoctorDetail",
  async (doctorId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get(`/admin/doctors/${doctorId}`);
      return data?.data?.doctor;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo cargar la información del médico.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Full patient detail (all fields the Patient model has)
export const fetchPatientDetail = createAsyncThunk(
  "admin/fetchPatientDetail",
  async (patientId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get(`/admin/patients/${patientId}`);
      return data?.data?.patient;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo cargar la información del paciente.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Appointment counts (total/cancelled/completed) for one doctor
export const fetchDoctorAppointmentStats = createAsyncThunk(
  "admin/fetchDoctorAppointmentStats",
  async (doctorId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get(`/admin/doctors/${doctorId}/appointment-stats`);
      return data?.data;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron cargar las estadísticas de citas del médico.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Appointment counts (total/cancelled/completed) for one patient
export const fetchPatientAppointmentStats = createAsyncThunk(
  "admin/fetchPatientAppointmentStats",
  async (patientId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get(`/admin/patients/${patientId}/appointment-stats`);
      return data?.data;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron cargar las estadísticas de citas del paciente.");
      return rejectWithValue(errorMsg);
    }
  }
);

// New-registrations-over-time (for the Estadísticas tab charts)
export const fetchNewUsersStats = createAsyncThunk(
  "admin/fetchNewUsersStats",
  async ({ type, granularity }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/statistics/new-users", {
        params: { type, granularity },
      });
      return { type, stats: data?.data?.stats || [] };
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron cargar las estadísticas.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Verify doctor (approve or reject)
export const verifyDoctor = createAsyncThunk(
  "admin/verifyDoctor",
  async ({ doctorId, action, notes }, { rejectWithValue, dispatch }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/doctors/${doctorId}/verify`, {
        action,
        notes,
      });
      
      // Refresh pending verifications after verification
      dispatch(fetchPendingVerifications());
      
      return data?.data?.doctor || data?.doctor;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo verificar al médico.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Verify (or reject) a doctor's DOCUMENTS — the "active" gate that makes them
// visible/bookable to patients (separate from access/login verifyDoctor).
export const verifyDoctorDocuments = createAsyncThunk(
  "admin/verifyDoctorDocuments",
  async ({ doctorId, action, notes }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(
        `/admin/doctors/${doctorId}/verify-documents`,
        { action, notes },
      );
      return data?.data?.doctor;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo verificar los documentos del médico.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Admin: delete one of a doctor's documents.
export const adminDeleteDoctorDocument = createAsyncThunk(
  "admin/deleteDoctorDocument",
  async ({ doctorId, documentId }, { rejectWithValue }) => {
    try {
      await axiosInstance.delete(`/admin/doctors/${doctorId}/documents/${documentId}`);
      return { documentId };
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo eliminar el documento."));
    }
  }
);

// Admin: replace one of a doctor's documents with a new PDF.
export const adminReplaceDoctorDocument = createAsyncThunk(
  "admin/replaceDoctorDocument",
  async ({ doctorId, documentId, file }, { rejectWithValue }) => {
    try {
      const formData = new FormData();
      formData.append("document", file);
      const { data } = await axiosInstance.put(
        `/admin/doctors/${doctorId}/documents/${documentId}`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      return data?.data?.document;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo reemplazar el documento."));
    }
  }
);

// Admin: approve/reject a doctor's proposed document change.
export const reviewDocumentChange = createAsyncThunk(
  "admin/reviewDocumentChange",
  async ({ doctorId, documentId, action, notes }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(
        `/admin/doctors/${doctorId}/documents/${documentId}/change`,
        { action, notes },
      );
      return data?.data?.document;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo revisar el cambio del documento."));
    }
  }
);

// Dashboard stats
export const fetchDashboardStats = createAsyncThunk(
  "admin/fetchDashboardStats",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/dashboard/stats");
      return data?.data || {};
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron cargar las estadísticas del panel.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Doctors list (paginated)
export const fetchDoctorsList = createAsyncThunk(
  "admin/fetchDoctorsList",
  async ({ page = 1, q, status } = {}, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/doctors", {
        params: { page, q: q || undefined, status: status || undefined },
      });
      return data?.data || {};
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo cargar la lista de médicos.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Patients list (paginated)
export const fetchPatientsList = createAsyncThunk(
  "admin/fetchPatientsList",
  async ({ page = 1, q, status } = {}, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/patients", {
        params: { page, q: q || undefined, status: status || undefined },
      });
      return data?.data || {};
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo cargar la lista de pacientes.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Block / unblock a doctor
export const blockDoctor = createAsyncThunk(
  "admin/blockDoctor",
  async ({ doctorId, reason }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/doctors/${doctorId}/block`, { reason });
      return data?.data?.user;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo bloquear al médico.");
      return rejectWithValue(errorMsg);
    }
  }
);
export const unblockDoctor = createAsyncThunk(
  "admin/unblockDoctor",
  async (doctorId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/doctors/${doctorId}/unblock`);
      return data?.data?.user;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo desbloquear al médico.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Enable / disable the admin-controlled video-calls feature gate for a doctor
export const enableDoctorVideoCalls = createAsyncThunk(
  "admin/enableDoctorVideoCalls",
  async (doctorId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/doctors/${doctorId}/enable-video-calls`);
      return data?.data?.doctor;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo habilitar la videollamada.");
      return rejectWithValue(errorMsg);
    }
  }
);
export const disableDoctorVideoCalls = createAsyncThunk(
  "admin/disableDoctorVideoCalls",
  async (doctorId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/doctors/${doctorId}/disable-video-calls`);
      return data?.data?.doctor;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo deshabilitar la videollamada.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Track D: admin edits a doctor's administrative data (strict allowlist)
export const updateDoctorAdmin = createAsyncThunk(
  "admin/updateDoctorAdmin",
  async ({ doctorId, fields }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/doctors/${doctorId}`, fields);
      return data?.data?.doctor;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron guardar los cambios.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Admin permanently deletes a doctor's account (hard delete + closure log)
export const deleteDoctorAdmin = createAsyncThunk(
  "admin/deleteDoctorAdmin",
  async ({ doctorId, password, reasonCode, reasonText }, { rejectWithValue }) => {
    try {
      await axiosInstance.delete(`/admin/doctors/${doctorId}`, {
        data: {
          password,
          reasonCode: reasonCode || undefined,
          reasonText: (reasonText || "").trim() || undefined,
        },
      });
      return doctorId;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo eliminar la cuenta del médico.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Track D: admin resends the email-verification code to a doctor
export const resendDoctorVerification = createAsyncThunk(
  "admin/resendDoctorVerification",
  async (doctorId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.post(`/admin/doctors/${doctorId}/resend-verification`);
      return data?.message ?? "Código de verificación reenviado.";
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo reenviar el correo de verificación.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Block / unblock a patient
export const blockPatient = createAsyncThunk(
  "admin/blockPatient",
  async ({ patientId, reason }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/patients/${patientId}/block`, { reason });
      return data?.data?.user;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo bloquear al paciente.");
      return rejectWithValue(errorMsg);
    }
  }
);
export const unblockPatient = createAsyncThunk(
  "admin/unblockPatient",
  async (patientId, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(`/admin/patients/${patientId}/unblock`);
      return data?.data?.user;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo desbloquear al paciente.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Doctor specialty-change requests (list + approve/reject)
export const fetchSpecialtyChangeRequests = createAsyncThunk(
  "admin/fetchSpecialtyChangeRequests",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/specialty-change-requests");
      return data?.data?.requests ?? [];
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudieron cargar las solicitudes."),
      );
    }
  }
);

export const approveSpecialtyChangeRequest = createAsyncThunk(
  "admin/approveSpecialtyChangeRequest",
  async (id, { rejectWithValue }) => {
    try {
      await axiosInstance.patch(`/admin/specialty-change-requests/${id}/approve`);
      return id;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo aprobar la solicitud."),
      );
    }
  }
);

export const rejectSpecialtyChangeRequest = createAsyncThunk(
  "admin/rejectSpecialtyChangeRequest",
  async ({ id, reviewNote }, { rejectWithValue }) => {
    try {
      await axiosInstance.patch(`/admin/specialty-change-requests/${id}/reject`, {
        reviewNote,
      });
      return id;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo rechazar la solicitud."),
      );
    }
  }
);

// Personal-data-change requests (name/birthDate/gender/documentId + document).
export const fetchPersonalDataChangeRequests = createAsyncThunk(
  "admin/fetchPersonalDataChangeRequests",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/personal-data-change-requests");
      return data?.data?.requests ?? [];
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudieron cargar las solicitudes."),
      );
    }
  }
);

export const approvePersonalDataChangeRequest = createAsyncThunk(
  "admin/approvePersonalDataChangeRequest",
  async (id, { rejectWithValue }) => {
    try {
      await axiosInstance.patch(`/admin/personal-data-change-requests/${id}/approve`);
      return id;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo aprobar la solicitud."),
      );
    }
  }
);

export const rejectPersonalDataChangeRequest = createAsyncThunk(
  "admin/rejectPersonalDataChangeRequest",
  async ({ id, reviewNote }, { rejectWithValue }) => {
    try {
      await axiosInstance.patch(`/admin/personal-data-change-requests/${id}/reject`, {
        reviewNote,
      });
      return id;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo rechazar la solicitud."),
      );
    }
  }
);

// Sub-specialty requests (each needs a document + approval).
export const fetchSubSpecialtyRequests = createAsyncThunk(
  "admin/fetchSubSpecialtyRequests",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/subspecialty-requests");
      return data?.data?.requests ?? [];
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudieron cargar las solicitudes."),
      );
    }
  }
);

export const approveSubSpecialtyRequest = createAsyncThunk(
  "admin/approveSubSpecialtyRequest",
  async ({ id, name }, { rejectWithValue }) => {
    try {
      // `name` (optional) lets the admin edit the sub-specialty before approving.
      await axiosInstance.patch(`/admin/subspecialty-requests/${id}/approve`, name ? { name } : {});
      return id;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo aprobar la solicitud."),
      );
    }
  }
);

export const rejectSubSpecialtyRequest = createAsyncThunk(
  "admin/rejectSubSpecialtyRequest",
  async ({ id, reviewNote }, { rejectWithValue }) => {
    try {
      await axiosInstance.patch(`/admin/subspecialty-requests/${id}/reject`, {
        reviewNote,
      });
      return id;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo rechazar la solicitud."),
      );
    }
  }
);

// Account closures — history of self-service deletions / registration
// cancellations (who left, when, why).
export const fetchAccountClosures = createAsyncThunk(
  "admin/fetchAccountClosures",
  async ({ page = 1, type, reason } = {}, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/account-closures", {
        params: { page, type: type || undefined, reason: reason || undefined },
      });
      return data?.data || {};
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo cargar el registro de cuentas cerradas."),
      );
    }
  }
);

export const fetchAccountClosuresStats = createAsyncThunk(
  "admin/fetchAccountClosuresStats",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/account-closures/stats");
      return data?.data || {};
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudieron cargar las estadísticas de cierres."),
      );
    }
  }
);

// #6: App config (runtime settings without a redeploy)
export const fetchAppConfig = createAsyncThunk(
  "admin/fetchAppConfig",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/admin/app-config");
      return data?.data?.config ?? [];
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo cargar la configuración."),
      );
    }
  }
);

export const setAppConfig = createAsyncThunk(
  "admin/setAppConfig",
  async ({ key, value, description, isPublic }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.patch(
        `/admin/app-config/${encodeURIComponent(key)}`,
        { value, description, isPublic },
      );
      return data?.data?.config;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo guardar la configuración."),
      );
    }
  }
);

export const deleteAppConfig = createAsyncThunk(
  "admin/deleteAppConfig",
  async (key, { rejectWithValue }) => {
    try {
      await axiosInstance.delete(`/admin/app-config/${encodeURIComponent(key)}`);
      return key;
    } catch (err) {
      return rejectWithValue(
        getUserFacingErrorMessage(err, "No se pudo eliminar la configuración."),
      );
    }
  }
);

// Logout admin
export const logoutAdmin = createAsyncThunk("admin/logoutAdmin", async () => {
  // Revoke the refresh token server-side, then clear local session.
  try {
    await axiosInstance.post("/auth/logout", { refreshToken: getAdminRefreshToken() });
  } catch (_) {}
  try {
    await axiosInstance.get("/auth/admin/logout");
  } catch (_) {}
  removeAdminToken();
  removeAdminRefreshToken();
  return true;
});

const initialState = {
  token: null,
  admin: null,
  pendingVerifications: [],
  selectedDoctor: null,
  selectedDoctorStats: null,
  stats: null,
  doctorsList: { items: [], page: 1, total: 0, totalPages: 1 },
  patientsList: { items: [], page: 1, total: 0, totalPages: 1 },
  selectedPatient: null,
  selectedPatientStats: null,
  newDoctorsStats: [],
  newPatientsStats: [],
  appConfig: [],
  specialtyChangeRequests: [],
  personalDataChangeRequests: [],
  subSpecialtyRequests: [],
  accountClosures: { items: [], page: 1, total: 0, totalPages: 1 },
  accountClosuresStats: null,
  loading: {
    appConfig: false,
    specialtyChangeRequests: false,
    personalDataChangeRequests: false,
    subSpecialtyRequests: false,
    accountClosures: false,
    accountClosuresStats: false,
    login: false,
    fetchMe: false,
    fetchPendingVerifications: false,
    fetchDoctorDetail: false,
    fetchPatientDetail: false,
    verifyDoctor: false,
    fetchStats: false,
    fetchDoctorsList: false,
    fetchPatientsList: false,
    blockUser: false,
    deleteDoctor: false,
    toggleVideoCalls: false,
    fetchDoctorAppointmentStats: false,
    fetchPatientAppointmentStats: false,
    fetchNewDoctorsStats: false,
    fetchNewPatientsStats: false,
  },
  error: {
    login: null,
    fetchMe: null,
    fetchPendingVerifications: null,
    fetchDoctorDetail: null,
    fetchPatientDetail: null,
    verifyDoctor: null,
    fetchStats: null,
    fetchDoctorsList: null,
    fetchPatientsList: null,
    blockUser: null,
    toggleVideoCalls: null,
    fetchDoctorAppointmentStats: null,
    fetchPatientAppointmentStats: null,
    fetchNewDoctorsStats: null,
    fetchNewPatientsStats: null,
  },
};

const adminSlice = createSlice({
  name: "admin",
  initialState,
  reducers: {
    clearAdminError: (state, action) => {
      const key = action.payload;
      if (key) {
        state.error[key] = null;
      } else {
        Object.keys(state.error).forEach((k) => {
          state.error[k] = null;
        });
      }
    },
    clearSelectedDoctor: (state) => {
      state.selectedDoctor = null;
      state.selectedDoctorStats = null;
    },
    setSelectedPatient: (state, action) => {
      state.selectedPatient = action.payload;
    },
    clearSelectedPatient: (state) => {
      state.selectedPatient = null;
      state.selectedPatientStats = null;
    },
  },
  extraReducers: (builder) => {
    // Login
    builder
      .addCase(loginAdmin.pending, (state) => {
        state.loading.login = true;
        state.error.login = null;
      })
      .addCase(loginAdmin.fulfilled, (state, action) => {
        state.loading.login = false;
        state.token = action.payload.token;
        state.admin = action.payload.admin;
      })
      .addCase(loginAdmin.rejected, (state, action) => {
        state.loading.login = false;
        state.error.login = action.payload;
      });

    // Fetch admin me
    builder
      .addCase(fetchAdminMe.pending, (state) => {
        state.loading.fetchMe = true;
        state.error.fetchMe = null;
      })
      .addCase(fetchAdminMe.fulfilled, (state, action) => {
        state.loading.fetchMe = false;
        state.admin = action.payload;
      })
      .addCase(fetchAdminMe.rejected, (state, action) => {
        state.loading.fetchMe = false;
        state.error.fetchMe = action.payload;
      });

    // Fetch pending verifications
    builder
      .addCase(fetchPendingVerifications.pending, (state) => {
        state.loading.fetchPendingVerifications = true;
        state.error.fetchPendingVerifications = null;
      })
      .addCase(fetchPendingVerifications.fulfilled, (state, action) => {
        state.loading.fetchPendingVerifications = false;
        state.pendingVerifications = action.payload;
      })
      .addCase(fetchPendingVerifications.rejected, (state, action) => {
        state.loading.fetchPendingVerifications = false;
        state.error.fetchPendingVerifications = action.payload;
      });

    // Fetch full doctor detail
    builder
      .addCase(fetchDoctorDetail.pending, (state) => {
        state.loading.fetchDoctorDetail = true;
        state.error.fetchDoctorDetail = null;
      })
      .addCase(fetchDoctorDetail.fulfilled, (state, action) => {
        state.loading.fetchDoctorDetail = false;
        state.selectedDoctor = action.payload;
      })
      .addCase(fetchDoctorDetail.rejected, (state, action) => {
        state.loading.fetchDoctorDetail = false;
        state.error.fetchDoctorDetail = action.payload;
      });

    // Fetch full patient detail
    builder
      .addCase(fetchPatientDetail.pending, (state) => {
        state.loading.fetchPatientDetail = true;
        state.error.fetchPatientDetail = null;
      })
      .addCase(fetchPatientDetail.fulfilled, (state, action) => {
        state.loading.fetchPatientDetail = false;
        state.selectedPatient = action.payload;
      })
      .addCase(fetchPatientDetail.rejected, (state, action) => {
        state.loading.fetchPatientDetail = false;
        state.error.fetchPatientDetail = action.payload;
      });

    // Per-doctor / per-patient appointment stats
    builder
      .addCase(fetchDoctorAppointmentStats.pending, (state) => {
        state.loading.fetchDoctorAppointmentStats = true;
        state.error.fetchDoctorAppointmentStats = null;
      })
      .addCase(fetchDoctorAppointmentStats.fulfilled, (state, action) => {
        state.loading.fetchDoctorAppointmentStats = false;
        state.selectedDoctorStats = action.payload;
      })
      .addCase(fetchDoctorAppointmentStats.rejected, (state, action) => {
        state.loading.fetchDoctorAppointmentStats = false;
        state.error.fetchDoctorAppointmentStats = action.payload;
      })
      .addCase(fetchPatientAppointmentStats.pending, (state) => {
        state.loading.fetchPatientAppointmentStats = true;
        state.error.fetchPatientAppointmentStats = null;
      })
      .addCase(fetchPatientAppointmentStats.fulfilled, (state, action) => {
        state.loading.fetchPatientAppointmentStats = false;
        state.selectedPatientStats = action.payload;
      })
      .addCase(fetchPatientAppointmentStats.rejected, (state, action) => {
        state.loading.fetchPatientAppointmentStats = false;
        state.error.fetchPatientAppointmentStats = action.payload;
      });

    // New-registrations-over-time (Estadísticas tab charts)
    builder
      .addCase(fetchNewUsersStats.pending, (state, action) => {
        const key = action.meta.arg.type === "doctors" ? "fetchNewDoctorsStats" : "fetchNewPatientsStats";
        state.loading[key] = true;
        state.error[key] = null;
      })
      .addCase(fetchNewUsersStats.fulfilled, (state, action) => {
        if (action.payload.type === "doctors") {
          state.loading.fetchNewDoctorsStats = false;
          state.newDoctorsStats = action.payload.stats;
        } else {
          state.loading.fetchNewPatientsStats = false;
          state.newPatientsStats = action.payload.stats;
        }
      })
      .addCase(fetchNewUsersStats.rejected, (state, action) => {
        const key = action.meta.arg.type === "doctors" ? "fetchNewDoctorsStats" : "fetchNewPatientsStats";
        state.loading[key] = false;
        state.error[key] = action.payload;
      });

    // Verify doctor
    builder
      .addCase(verifyDoctor.pending, (state) => {
        state.loading.verifyDoctor = true;
        state.error.verifyDoctor = null;
      })
      .addCase(verifyDoctor.fulfilled, (state, action) => {
        state.loading.verifyDoctor = false;
        // Remove from pending verifications if approved/rejected
        state.pendingVerifications = state.pendingVerifications.filter(
          (doc) => doc._id !== action.payload._id
        );
        state.selectedDoctor = null;
        state.selectedDoctorStats = null;
      })
      .addCase(verifyDoctor.rejected, (state, action) => {
        state.loading.verifyDoctor = false;
        state.error.verifyDoctor = action.payload;
      });

    // Dashboard stats
    builder
      .addCase(fetchDashboardStats.pending, (state) => {
        state.loading.fetchStats = true;
        state.error.fetchStats = null;
      })
      .addCase(fetchDashboardStats.fulfilled, (state, action) => {
        state.loading.fetchStats = false;
        state.stats = action.payload;
      })
      .addCase(fetchDashboardStats.rejected, (state, action) => {
        state.loading.fetchStats = false;
        state.error.fetchStats = action.payload;
      });

    // Doctors list
    builder
      .addCase(fetchDoctorsList.pending, (state) => {
        state.loading.fetchDoctorsList = true;
        state.error.fetchDoctorsList = null;
      })
      .addCase(fetchDoctorsList.fulfilled, (state, action) => {
        state.loading.fetchDoctorsList = false;
        state.doctorsList = {
          items: action.payload.doctors || [],
          page: action.payload.page || 1,
          total: action.payload.total || 0,
          totalPages: action.payload.totalPages || 1,
        };
      })
      .addCase(fetchDoctorsList.rejected, (state, action) => {
        state.loading.fetchDoctorsList = false;
        state.error.fetchDoctorsList = action.payload;
      });

    // Patients list
    builder
      .addCase(fetchPatientsList.pending, (state) => {
        state.loading.fetchPatientsList = true;
        state.error.fetchPatientsList = null;
      })
      .addCase(fetchPatientsList.fulfilled, (state, action) => {
        state.loading.fetchPatientsList = false;
        state.patientsList = {
          items: action.payload.patients || [],
          page: action.payload.page || 1,
          total: action.payload.total || 0,
          totalPages: action.payload.totalPages || 1,
        };
      })
      .addCase(fetchPatientsList.rejected, (state, action) => {
        state.loading.fetchPatientsList = false;
        state.error.fetchPatientsList = action.payload;
      });

    // Block / unblock doctor
    const applyDoctorUpdate = (state, updated) => {
      if (!updated) return;
      state.doctorsList.items = state.doctorsList.items.map((d) =>
        d._id === updated._id ? { ...d, ...updated } : d
      );
      if (state.selectedDoctor?._id === updated._id) {
        state.selectedDoctor = { ...state.selectedDoctor, ...updated };
      }
    };
    builder
      .addCase(blockDoctor.pending, (state) => {
        state.loading.blockUser = true;
        state.error.blockUser = null;
      })
      .addCase(blockDoctor.fulfilled, (state, action) => {
        state.loading.blockUser = false;
        applyDoctorUpdate(state, action.payload);
      })
      .addCase(blockDoctor.rejected, (state, action) => {
        state.loading.blockUser = false;
        state.error.blockUser = action.payload;
      })
      .addCase(unblockDoctor.pending, (state) => {
        state.loading.blockUser = true;
        state.error.blockUser = null;
      })
      .addCase(unblockDoctor.fulfilled, (state, action) => {
        state.loading.blockUser = false;
        applyDoctorUpdate(state, action.payload);
      })
      .addCase(unblockDoctor.rejected, (state, action) => {
        state.loading.blockUser = false;
        state.error.blockUser = action.payload;
      });

    // Enable / disable doctor video calls
    builder
      .addCase(enableDoctorVideoCalls.pending, (state) => {
        state.loading.toggleVideoCalls = true;
        state.error.toggleVideoCalls = null;
      })
      .addCase(enableDoctorVideoCalls.fulfilled, (state, action) => {
        state.loading.toggleVideoCalls = false;
        applyDoctorUpdate(state, action.payload);
      })
      .addCase(enableDoctorVideoCalls.rejected, (state, action) => {
        state.loading.toggleVideoCalls = false;
        state.error.toggleVideoCalls = action.payload;
      })
      .addCase(disableDoctorVideoCalls.pending, (state) => {
        state.loading.toggleVideoCalls = true;
        state.error.toggleVideoCalls = null;
      })
      .addCase(disableDoctorVideoCalls.fulfilled, (state, action) => {
        state.loading.toggleVideoCalls = false;
        applyDoctorUpdate(state, action.payload);
      })
      .addCase(disableDoctorVideoCalls.rejected, (state, action) => {
        state.loading.toggleVideoCalls = false;
        state.error.toggleVideoCalls = action.payload;
      })
      // Track D: admin edited administrative data — reflect it in the panel.
      .addCase(updateDoctorAdmin.fulfilled, (state, action) => {
        applyDoctorUpdate(state, action.payload);
      });

    // Block / unblock patient
    const applyPatientUpdate = (state, updated) => {
      if (!updated) return;
      state.patientsList.items = state.patientsList.items.map((p) =>
        p._id === updated._id ? { ...p, ...updated } : p
      );
      if (state.selectedPatient?._id === updated._id) {
        state.selectedPatient = { ...state.selectedPatient, ...updated };
      }
    };
    builder
      .addCase(blockPatient.pending, (state) => {
        state.loading.blockUser = true;
        state.error.blockUser = null;
      })
      .addCase(blockPatient.fulfilled, (state, action) => {
        state.loading.blockUser = false;
        applyPatientUpdate(state, action.payload);
      })
      .addCase(blockPatient.rejected, (state, action) => {
        state.loading.blockUser = false;
        state.error.blockUser = action.payload;
      })
      .addCase(unblockPatient.pending, (state) => {
        state.loading.blockUser = true;
        state.error.blockUser = null;
      })
      .addCase(unblockPatient.fulfilled, (state, action) => {
        state.loading.blockUser = false;
        applyPatientUpdate(state, action.payload);
      })
      .addCase(unblockPatient.rejected, (state, action) => {
        state.loading.blockUser = false;
        state.error.blockUser = action.payload;
      });

    // Specialty-change requests
    builder.addCase(fetchSpecialtyChangeRequests.pending, (state) => {
      state.loading.specialtyChangeRequests = true;
    });
    builder.addCase(fetchSpecialtyChangeRequests.fulfilled, (state, { payload }) => {
      state.loading.specialtyChangeRequests = false;
      state.specialtyChangeRequests = payload;
    });
    builder.addCase(fetchSpecialtyChangeRequests.rejected, (state) => {
      state.loading.specialtyChangeRequests = false;
    });
    builder.addCase(approveSpecialtyChangeRequest.fulfilled, (state, { payload: id }) => {
      state.specialtyChangeRequests = state.specialtyChangeRequests.filter((r) => r._id !== id);
    });
    builder.addCase(rejectSpecialtyChangeRequest.fulfilled, (state, { payload: id }) => {
      state.specialtyChangeRequests = state.specialtyChangeRequests.filter((r) => r._id !== id);
    });

    // Personal-data-change requests
    builder.addCase(fetchPersonalDataChangeRequests.pending, (state) => {
      state.loading.personalDataChangeRequests = true;
    });
    builder.addCase(fetchPersonalDataChangeRequests.fulfilled, (state, { payload }) => {
      state.loading.personalDataChangeRequests = false;
      state.personalDataChangeRequests = payload;
    });
    builder.addCase(fetchPersonalDataChangeRequests.rejected, (state) => {
      state.loading.personalDataChangeRequests = false;
    });
    builder.addCase(approvePersonalDataChangeRequest.fulfilled, (state, { payload: id }) => {
      state.personalDataChangeRequests = state.personalDataChangeRequests.filter((r) => r._id !== id);
    });
    builder.addCase(rejectPersonalDataChangeRequest.fulfilled, (state, { payload: id }) => {
      state.personalDataChangeRequests = state.personalDataChangeRequests.filter((r) => r._id !== id);
    });

    // Sub-specialty requests
    builder.addCase(fetchSubSpecialtyRequests.pending, (state) => {
      state.loading.subSpecialtyRequests = true;
    });
    builder.addCase(fetchSubSpecialtyRequests.fulfilled, (state, { payload }) => {
      state.loading.subSpecialtyRequests = false;
      state.subSpecialtyRequests = payload;
    });
    builder.addCase(fetchSubSpecialtyRequests.rejected, (state) => {
      state.loading.subSpecialtyRequests = false;
    });
    builder.addCase(approveSubSpecialtyRequest.fulfilled, (state, { payload: id }) => {
      state.subSpecialtyRequests = state.subSpecialtyRequests.filter((r) => r._id !== id);
    });
    builder.addCase(rejectSubSpecialtyRequest.fulfilled, (state, { payload: id }) => {
      state.subSpecialtyRequests = state.subSpecialtyRequests.filter((r) => r._id !== id);
    });

    // Account closures
    builder.addCase(fetchAccountClosures.pending, (state) => {
      state.loading.accountClosures = true;
    });
    builder.addCase(fetchAccountClosures.fulfilled, (state, { payload }) => {
      state.loading.accountClosures = false;
      state.accountClosures = {
        items: payload.closures ?? [],
        page: payload.page ?? 1,
        total: payload.total ?? 0,
        totalPages: payload.totalPages ?? 1,
      };
    });
    builder.addCase(fetchAccountClosures.rejected, (state) => {
      state.loading.accountClosures = false;
    });
    builder.addCase(fetchAccountClosuresStats.pending, (state) => {
      state.loading.accountClosuresStats = true;
    });
    builder.addCase(fetchAccountClosuresStats.fulfilled, (state, { payload }) => {
      state.loading.accountClosuresStats = false;
      state.accountClosuresStats = payload;
    });
    builder.addCase(fetchAccountClosuresStats.rejected, (state) => {
      state.loading.accountClosuresStats = false;
    });

    // Admin deletes a doctor account
    builder.addCase(deleteDoctorAdmin.pending, (state) => {
      state.loading.deleteDoctor = true;
    });
    builder.addCase(deleteDoctorAdmin.fulfilled, (state, { payload: doctorId }) => {
      state.loading.deleteDoctor = false;
      if (state.doctorsList?.items) {
        state.doctorsList.items = state.doctorsList.items.filter((d) => d._id !== doctorId);
      }
      if (state.selectedDoctor?._id === doctorId) {
        state.selectedDoctor = null;
        state.selectedDoctorStats = null;
      }
    });
    builder.addCase(deleteDoctorAdmin.rejected, (state) => {
      state.loading.deleteDoctor = false;
    });

    // #6: app config
    builder.addCase(fetchAppConfig.pending, (state) => {
      state.loading.appConfig = true;
    });
    builder.addCase(fetchAppConfig.fulfilled, (state, { payload }) => {
      state.loading.appConfig = false;
      state.appConfig = payload;
    });
    builder.addCase(fetchAppConfig.rejected, (state) => {
      state.loading.appConfig = false;
    });
    builder.addCase(setAppConfig.fulfilled, (state, { payload }) => {
      if (!payload) return;
      const idx = state.appConfig.findIndex((c) => c.key === payload.key);
      if (idx >= 0) state.appConfig[idx] = payload;
      else state.appConfig.push(payload);
    });
    builder.addCase(deleteAppConfig.fulfilled, (state, { payload: key }) => {
      state.appConfig = state.appConfig.filter((c) => c.key !== key);
    });

    builder.addCase(logoutAdmin.fulfilled, (state) => {
      Object.assign(state, initialState);
    });
  },
});

export const { clearAdminError, clearSelectedDoctor, setSelectedPatient, clearSelectedPatient } = adminSlice.actions;
export default adminSlice.reducer;
