import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../utils/axiosInstance";
import { getToken, getUserType } from "../../utils/tokenStorage";

const getInitialLanguage = () => {
  if (typeof window === "undefined") return "es";
  const stored = localStorage.getItem("language");
  return stored === "es" || stored === "en" ? stored : "es";
};

/**
 * Persist the selected UI language to the logged-in user's account so the
 * backend can localize notifications and emails to it (the Accept-Language
 * header only covers live requests, not events triggered by others). Best-effort
 * and fire-and-forget: a failure here must never disrupt the language switch.
 * Admins have no preferredLanguage field, so they're skipped.
 */
export const syncPreferredLanguage = createAsyncThunk(
  "language/syncPreferred",
  async (code) => {
    if (code !== "es" && code !== "en") return;
    if (!getToken()) return; // not logged in
    const type = getUserType();
    const path =
      type === "doctor" ? "/doctors/me" : type === "secretary" ? "/secretaries/me" : null;
    if (!path) return;
    try {
      await api.patch(path, { preferredLanguage: code });
    } catch (_) {
      // Non-fatal — the toggle already applied locally; we'll resync next time.
    }
  },
);

const initialState = {
  language: getInitialLanguage(),
};

const languageSlice = createSlice({
  name: "language",
  initialState,
  reducers: {
    setLanguage: (state, action) => {
      const code = action.payload;
      if (code === "es" || code === "en") {
        state.language = code;
        if (typeof window !== "undefined") localStorage.setItem("language", code);
      }
    },
  },
});

export const { setLanguage } = languageSlice.actions;
export default languageSlice.reducer;
