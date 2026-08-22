// src/redux/slices/appointmentsSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../utils/axiosInstance";
import { getUserType } from "../../utils/tokenStorage";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

const normalize = (data) => {
  const root =
    data?.data?.appointments ||
    data?.appointments ||
    data?.data ||
    data ||
    [];
  if (Array.isArray(root)) return root;
  if (Array.isArray(root?.docs)) return root.docs;
  if (Array.isArray(root?.items)) return root.items;
  if (Array.isArray(root?.results)) return root.results;
  if (Array.isArray(root?.appointments)) return root.appointments;
  return [];
};

export const fetchAppointments = createAsyncThunk(
  "appointments/fetch",
  async ({ doctorId, from, to, clinicId }, { rejectWithValue, getState }) => {
    try {
      // Check if user is a secretary FIRST
      const userType = getUserType() || getState()?.auth?.userType;
      const isSecretary = userType === "secretary";
      
      const params = {};
      
      // For secretaries: only add date filters if explicitly provided
      // If not provided, fetch ALL appointments (no date filtering)
      if (!isSecretary || (from && to)) {
        // Backend now supports both startDate/endDate and start/from/to/end
        if (from) {
          params.startDate = from;
          params.start = from; // Also send for compatibility
        }
        if (to) {
          params.endDate = to;
          params.end = to; // Also send for compatibility
        }
      }
      
      // Add clinic filtering if provided
      if (clinicId && clinicId !== "ALL") {
        params.clinicId = clinicId;
        params.clinic = clinicId; // Also send for compatibility
      }

      let endpoint;
      if (isSecretary) {
        // For secretaries, use secretary endpoint
        endpoint = "/secretaries/me/appointments";
        // Add doctorId filter ONLY if provided and not undefined/null
        // If undefined/null, don't add it to params so backend returns appointments for all linked doctors
        if (doctorId !== undefined && doctorId !== null && doctorId !== "") {
          params.doctorId = doctorId;
        }
      } else {
        // For doctors, use doctor endpoint
        endpoint = "/doctors/me/appointments";
      }

      // Include cancelled appointments in the response
      params.includeCancelled = true;
      
      let data;
      try {
        const response = await api.get(endpoint, { 
          params: params,
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
          },
        });
        data = response.data;
        
      } catch (err) {
        throw err;
      }
      
      const normalized = normalize(data);
      
      
      return normalized;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudieron cargar las citas."));
    }
  }
);

/** Build a clean payload for POST /appointments: no empty strings, only defined values. */
function sanitizeCreatePayload(payload) {
  const doctorId = payload.doctorId;
  let doctorIdValue = doctorId;
  if (doctorId && typeof doctorId !== "string") {
    doctorIdValue = doctorId._id || doctorId.id || null;
  }
  if (!doctorIdValue) {
    return null;
  }
  const out = {
    doctorId: doctorIdValue,
    appointmentTypeId: payload.appointmentTypeId || undefined,
    start: payload.start,
    end: payload.end,
    reservationGroupId: payload.reservationGroupId || undefined,
  };
  if (payload.patientId) {
    out.patientId = payload.patientId;
  } else if (payload.guestPatient && typeof payload.guestPatient === "object") {
    const g = payload.guestPatient;
    out.guestPatient = {
      fullName: (g.fullName && String(g.fullName).trim()) || undefined,
      email: (g.email && String(g.email).trim()) || undefined,
      phone: (g.phone && String(g.phone).trim()) || undefined,
      documentId: (g.documentId && String(g.documentId).trim()) || undefined,
    };
    if (!out.guestPatient.fullName || !out.guestPatient.email || !out.guestPatient.phone || !out.guestPatient.documentId) {
      return null;
    }
  }
  if (payload.reason && String(payload.reason).trim()) out.reason = payload.reason.trim();
  if (payload.clinicId && String(payload.clinicId).trim() && payload.clinicId !== "ALL") out.clinicId = payload.clinicId.trim();
  // Modality ('in_person' | 'video_call') — required by the backend when the
  // appointment type allows both; must be forwarded, not stripped here.
  if (payload.modality && ["in_person", "video_call"].includes(payload.modality)) out.modality = payload.modality;
  if (payload.overridePassword && String(payload.overridePassword).trim()) out.overridePassword = payload.overridePassword.trim();
  return out;
}

export const createAppointment = createAsyncThunk(
  "appointments/create",
  async (payload, { rejectWithValue }) => {
    try {
      const body = sanitizeCreatePayload(payload);
      if (!body) {
        return rejectWithValue("Error: Formato de doctorId inválido o datos del paciente incompletos.");
      }
      if (!body.start || !body.end || !body.appointmentTypeId) {
        return rejectWithValue("Error: Faltan fecha, hora o tipo de cita.");
      }
      if (!body.reservationGroupId) {
        return rejectWithValue("La reserva ha expirado. Por favor, selecciona de nuevo la fecha y hora.");
      }

      const { data } = await api.post("/appointments", body);
      api.clearCache?.("/doctors/me/appointments");
      api.clearCache?.("/secretaries/me/appointments");
      return data?.data?.appointment || data?.appointment || data?.data || data;
    } catch (err) {
      const res = err?.response;
      const data = res?.data;
      const errorMessage = getUserFacingErrorMessage(err, "No se pudo crear la cita.");
      const errorsList = Array.isArray(data?.errors) ? data.errors : null;
      if (res?.status === 400) {
        console.warn("[createAppointment] 400 Bad Request – backend response:", JSON.stringify(data || {}));
      }
      const toShow = errorsList?.length
        ? errorsList.map((e) => e?.msg || e?.message || e).join(". ")
        : errorMessage;
      return rejectWithValue(toShow);
    }
  }
);

export const updateAppointment = createAsyncThunk(
  "appointments/update",
  async ({ id, start, end, doctorId, ...rest }, { rejectWithValue, getState }) => {
    // Ensure doctorId is a string, not an object
    let doctorIdValue = null;
    if (doctorId) {
      if (typeof doctorId === 'string') {
        doctorIdValue = doctorId;
      } else if (doctorId._id) {
        doctorIdValue = doctorId._id;
      } else if (doctorId.id) {
        doctorIdValue = doctorId.id;
      }
    }
    
    // Build the payload - ensure we have all required fields.
    // Do not send status: backend sets status to 'pending' when start/end/appointmentTypeId change
    // (patient is notified and must approve); we use the returned appointment for UI.
    const { status: _omitStatus, ...restWithoutStatus } = rest;
    const payload = {
      start,
      end,
      ...restWithoutStatus,
    };
    
    // If doctorId is provided, include it (might be needed for permission checks)
    if (doctorIdValue) {
      payload.doctorId = doctorIdValue;
    }
    
    try {
      const { data } = await api.patch(`/appointments/${id}`, payload);
      api.clearCache?.("/doctors/me/appointments");
      api.clearCache?.("/secretaries/me/appointments");
      return data?.data?.appointment || data?.appointment || data?.data || data;
    } catch (err) {
      const errorMessage = getUserFacingErrorMessage(err, "No se pudo actualizar la cita.");
      return rejectWithValue(errorMessage);
    }
  }
);

export const deleteAppointment = createAsyncThunk(
  "appointments/delete",
  async ({ id, cancellationReason = "" }, { rejectWithValue }) => {
    try {
      await api.delete(`/appointments/${id}`, { data: { cancellationReason } });
      api.clearCache?.("/doctors/me/appointments");
      api.clearCache?.("/secretaries/me/appointments");
      return id;
    } catch (err) {
      return rejectWithValue(getUserFacingErrorMessage(err, "No se pudo eliminar la cita."));
    }
  }
);

const initialState = {
  items: [],
  loading: false,
  error: null,
  lastQuery: { doctorId: null, from: null, to: null, location: "ALL", clinicId: "ALL" },
};

const appointmentsSlice = createSlice({
  name: "appointments",
  initialState,
  reducers: {
    clearAppointmentsError: (s) => { s.error = null; },
    /** Reset appointments state (e.g. on logout) so the next user doesn't see previous user's data. */
    resetAppointments: () => initialState,
    /** Optimistic update: patch one appointment's start/end locally (for drag/resize/edit). */
    patchAppointmentLocally: (s, a) => {
      const { id, start, end } = a.payload || {};
      if (!id || !start || !end) return;
      const idx = s.items.findIndex((it) => it._id === id);
      if (idx === -1) return;
      const item = s.items[idx];
      s.items = s.items.slice();
      s.items[idx] = {
        ...item,
        start,
        end,
        scheduledStart: start,
        scheduledEnd: end,
      };
    },
  },
  extraReducers: (b) => {
    b
      .addCase(fetchAppointments.pending, (s, a) => {
        s.loading = true;
        s.error = null;
        const { doctorId, from, to, location, clinicId } = a.meta.arg || {};
        s.lastQuery = { doctorId: doctorId ?? null, from: from ?? null, to: to ?? null, location: location ?? "ALL", clinicId: clinicId ?? "ALL" };
      })
      .addCase(fetchAppointments.fulfilled, (s, a) => {
        s.loading = false;
        const newAppointments = a.payload || [];
        const { doctorId } = a.meta.arg || {};
        
        // For secretaries: if doctorId is undefined (fetching ALL), merge with existing
        // For doctors or specific doctor fetch: replace
        const userType = getUserType();
        const isSecretary = userType === "secretary";
        
        if (isSecretary && doctorId === undefined) {
          // Merge appointments, avoiding duplicates
          const existingIds = new Set(s.items.map(item => item._id));
          const uniqueNew = newAppointments.filter(item => !existingIds.has(item._id));
          s.items = [...s.items, ...uniqueNew];
        } else {
          // Replace for doctors or specific doctor fetch
          s.items = newAppointments;
        }
      })
      .addCase(fetchAppointments.rejected, (s, a) => {
        s.loading = false;
        s.error = a.payload || "Error al cargar citas";
      })

      .addCase(createAppointment.fulfilled, (s, a) => {
        // Add new appointment to the list (avoid duplicates)
        const newItem = a.payload;
        if (newItem && !s.items.find(item => item._id === newItem._id)) {
          s.items = [...s.items, newItem];
        }
      })

      .addCase(updateAppointment.fulfilled, (s, a) => {
        const updated = a.payload;
        if (!updated?._id) return;
        s.items = s.items.map((it) => (it._id === updated._id ? updated : it));
      })

      .addCase(deleteAppointment.fulfilled, (s, a) => {
        const id = a.payload;
        s.items = s.items.filter((it) => it._id !== id);
      });
  },
});

export const { clearAppointmentsError, resetAppointments, patchAppointmentLocally } = appointmentsSlice.actions;
export default appointmentsSlice.reducer;
