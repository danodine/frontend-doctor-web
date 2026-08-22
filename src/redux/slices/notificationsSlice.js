// src/redux/slices/notificationsSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../utils/axiosInstance";

const normalizeList = (data) => {
  const root =
    data?.data?.notifications ||
    data?.notifications ||
    data?.data ||
    data ||
    [];
  return Array.isArray(root) ? root : [];
};

export const fetchDoctorNotifications = createAsyncThunk(
  "notifications/fetchDoctorNotifications",
  async ({ unreadOnly } = {}, { rejectWithValue }) => {
    try {
      const params = unreadOnly ? { unreadOnly: "true" } : {};
      const { data } = await api.get("/doctors/me/notifications", { params });
      const notifications = normalizeList(data);
      const unreadCount = data?.results ?? notifications.filter((n) => !n.readAt).length;
      return { notifications, unreadCount };
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudieron cargar las notificaciones"
      );
    }
  }
);

/** Fetches only unread count for badge (polling). Does not replace full list. */
export const fetchDoctorNotificationCount = createAsyncThunk(
  "notifications/fetchDoctorNotificationCount",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/doctors/me/notifications", {
        params: { unreadOnly: "true" },
      });
      const list = normalizeList(data);
      const count = data?.results ?? list.length;
      return count;
    } catch (err) {
      return rejectWithValue(null);
    }
  }
);

export const markNotificationRead = createAsyncThunk(
  "notifications/markNotificationRead",
  async (id, { rejectWithValue }) => {
    try {
      await api.patch(`/doctors/me/notifications/${id}/read`);
      return id;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudo marcar como leída"
      );
    }
  }
);

/** Mark every unread notification read in one request (S8: clears the badge
 *  once the doctor opens the notifications view). */
export const markAllNotificationsRead = createAsyncThunk(
  "notifications/markAllNotificationsRead",
  async (_, { rejectWithValue }) => {
    try {
      await api.patch("/doctors/me/notifications/read-all");
      return true;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudieron marcar como leídas"
      );
    }
  }
);

/** Delete a single notification. Read notifications are also purged
 *  automatically 10 days after being read, server-side; this is the manual
 *  "dismiss" the doctor can trigger at any time. */
export const deleteNotification = createAsyncThunk(
  "notifications/deleteNotification",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/doctors/me/notifications/${id}`);
      return id;
    } catch (err) {
      return rejectWithValue(
        err?.response?.data?.message || "No se pudo eliminar la notificación"
      );
    }
  }
);

const initialState = {
  notifications: [],
  unreadCount: 0,
  loading: false,
  countLoading: false,
  error: null,
};

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // fetchDoctorNotifications
      .addCase(fetchDoctorNotifications.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDoctorNotifications.fulfilled, (state, { payload }) => {
        state.loading = false;
        state.notifications = payload.notifications ?? [];
        if (payload.unreadCount !== undefined) {
          state.unreadCount = payload.unreadCount;
        } else {
          state.unreadCount = state.notifications.filter((n) => !n.readAt).length;
        }
        state.error = null;
      })
      .addCase(fetchDoctorNotifications.rejected, (state, { payload }) => {
        state.loading = false;
        state.error = payload ?? "Error al cargar notificaciones";
      })
      // fetchDoctorNotificationCount
      .addCase(fetchDoctorNotificationCount.pending, (state) => {
        state.countLoading = true;
      })
      .addCase(fetchDoctorNotificationCount.fulfilled, (state, { payload }) => {
        state.countLoading = false;
        state.unreadCount = typeof payload === "number" ? payload : 0;
      })
      .addCase(fetchDoctorNotificationCount.rejected, (state) => {
        state.countLoading = false;
      })
      // markNotificationRead — optimistic: flip to read immediately on
      // dispatch, roll back if the request fails. (Callers only dispatch for
      // currently-unread notifications, so the rollback is unambiguous.)
      .addCase(markNotificationRead.pending, (state, { meta }) => {
        const n = state.notifications.find((x) => x._id === meta.arg);
        if (n && !n.readAt) {
          n.readAt = new Date().toISOString();
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })
      .addCase(markNotificationRead.rejected, (state, { meta }) => {
        const n = state.notifications.find((x) => x._id === meta.arg);
        if (n && n.readAt) {
          n.readAt = null;
          state.unreadCount += 1;
        }
      })
      // markAllNotificationsRead
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        const now = new Date().toISOString();
        state.notifications.forEach((n) => {
          if (!n.readAt) n.readAt = now;
        });
        state.unreadCount = 0;
      })
      // deleteNotification — remove on success. Deleting an unread one also
      // drops it from the badge count.
      .addCase(deleteNotification.fulfilled, (state, { payload }) => {
        const removed = state.notifications.find((n) => n._id === payload);
        if (removed && !removed.readAt) {
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
        state.notifications = state.notifications.filter(
          (n) => n._id !== payload
        );
      })
      .addCase(deleteNotification.rejected, (state, { payload }) => {
        state.error = payload ?? "No se pudo eliminar la notificación";
      });
  },
});

export const { clearError } = notificationsSlice.actions;

export const selectNotifications = (s) => s.notifications?.notifications ?? [];
export const selectUnreadCount = (s) => s.notifications?.unreadCount ?? 0;
export const selectNotificationsLoading = (s) => s.notifications?.loading ?? false;
export const selectNotificationsError = (s) => s.notifications?.error ?? null;

export default notificationsSlice.reducer;
