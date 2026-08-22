import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

import { ActiveVideoCallProvider } from "./contexts/ActiveVideoCallContext";
import AppLayout from "./layouts/AppLayout";
import AuthLayout from "./layouts/AuthLayout";
import RequireAuth from "./routes/RequireAuth";

import Login from "./pages/auth/Login";
import AdminLogin from "./pages/auth/AdminLogin";
import Signup from "./pages/auth/SignupDoctor";
import ForgotPassword from "./pages/auth/ForgotPassword";
import VerifyEmail from "./pages/auth/VerifyEmail";
import CancelRegistration from "./pages/auth/CancelRegistration";
import Dashboard from "./pages/Dashboard/Dashboard";
import Profile from "./pages/Dashboard/Profile";
import Patients from "./pages/Dashboard/Patients";
import PatientHistory from "./pages/Dashboard/PatientHistory/index";
import Appointments from "./pages/Dashboard/Appointments";
import Statistics from "./pages/Dashboard/Statistics";
import SecretaryDoctors from "./pages/Dashboard/SecretaryDoctors";
import SecretaryPatients from "./pages/Dashboard/SecretaryPatients";
import PatientAppointmentHistory from "./pages/Dashboard/PatientAppointmentHistory";
import Chat from "./pages/Dashboard/Chat";
import AdminDashboard from "./pages/admin/AdminDashboard";
import PlaceholderPage from "./pages/Dashboard/PlaceholderPage";
import Notifications from "./pages/Dashboard/Notifications";
import HelpPage from "./pages/Dashboard/HelpPage";
import HelpCategoryPage from "./pages/Dashboard/HelpCategoryPage";
import DoctorPublicProfile from "./pages/public/DoctorPublicProfile";

export default function App() {
  const token = useSelector((s) => s.auth.token);

  return (
    <Routes>
      {/* M15: public deep-link fallback — no auth, no layout */}
      <Route path="/doctor/:id" element={<DoctorPublicProfile />} />

      {/* Auth routes (NO sidebar) */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/cancel-registration" element={<CancelRegistration />} />
      </Route>

      {/* Admin routes (NO sidebar) */}
      <Route path="/admin">
        <Route path="dashboard" element={<AdminDashboard />} />
      </Route>

      {/* App routes (WITH sidebar) */}
      <Route
        element={
          <RequireAuth>
            <ActiveVideoCallProvider>
              <AppLayout />
            </ActiveVideoCallProvider>
          </RequireAuth>
        }
      >
        <Route
          path="/"
          element={<Navigate to={token ? "/dashboard" : "/login"} replace />}
        />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/citas" element={<Appointments />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/notificaciones" element={<Notifications />} />
        {/* Documents moved into the doctor profile; redirect old links there. */}
        <Route path="/documentos" element={<Navigate to="/perfil" replace />} />
        <Route path="/pacientes" element={<Patients />} />
        <Route path="/pacientes/:patientId" element={<PatientHistory />} />
        <Route path="/doctores" element={<SecretaryDoctors />} />
        <Route path="/pacientes-secretaria" element={<SecretaryPatients />} />
        <Route
          path="/pacientes-secretaria/:patientId/citas"
          element={<PatientAppointmentHistory />}
        />
        <Route path="/estadisticas" element={<Statistics />} />
        <Route path="/ayuda" element={<HelpPage />} />
        <Route path="/ayuda/:slug" element={<HelpCategoryPage />} />
        <Route path="/perfil" element={<Profile />} />
      </Route>

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
