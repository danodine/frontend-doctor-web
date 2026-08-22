// src/redux/store.js
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import languages from "./slices/languageSlice";
import appointmentsReducer from "./slices/appointmentsSlice";
import doctorReducer from "./slices/doctorSlice";
import statisticsReducer from "./slices/statisticsSlice";
import adminReducer from "./slices/adminSlice";
import documentsReducer from "./slices/documentsSlice";
import secretaryReducer from "./slices/secretarySlice";
import notificationsReducer from "./slices/notificationsSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    language: languages,
    appointments: appointmentsReducer,
    doctor: doctorReducer,
    secretary: secretaryReducer,
    statistics: statisticsReducer,
    admin: adminReducer,
    documents: documentsReducer,
    notifications: notificationsReducer,
  },
});

export const selectAuth = (s) => s.auth;