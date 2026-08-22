import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import DoctorCalendar from "../../components/DoctorCalendar";
import { fetchDoctorMe } from "../../redux/slices/doctorSlice";
import { getUserType } from "../../utils/tokenStorage";
import api from "../../utils/axiosInstance";
import { useTranslation } from "../../hooks/useTranslation";

export default function StartPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const d = t.dashboard || {};
  const { me, loading } = useSelector((s) => s.doctor);
  const authUser = useSelector((s) => s.auth.user);
  const userTypeFromState = useSelector((s) => s.auth.userType);
  const userTypeFromUser = useSelector((s) => s.auth.user?.type);
  const userTypeFromAuthUser = authUser?.type;
  const userRoleFromAuthUser = authUser?.role;
  
  // Read from localStorage as fallback
  const userTypeFromStorage = getUserType();
  
  // Try all sources, with localStorage as fallback
  const userType = userTypeFromState || userTypeFromUser || userTypeFromAuthUser || userTypeFromStorage;
  const isSecretary = userType === "secretary" || userTypeFromAuthUser === "secretary" || userRoleFromAuthUser === "secretary";
  
  // State to track if we're waiting for userType
  const [waitingForUserType, setWaitingForUserType] = useState(!userType);
  // Required for appointment creation: working hours within clinics and appointment types (fetched when me is loaded)
  const [appointmentTypes, setAppointmentTypes] = useState([]);
  const [schedulesFromClinics, setSchedulesFromClinics] = useState([]);
  const [requirementsLoaded, setRequirementsLoaded] = useState(false);

  // Debug logging

  // Update waiting state when userType becomes available
  useEffect(() => {
    if (userType && waitingForUserType) {
      setWaitingForUserType(false);
    } else if (!userType && !waitingForUserType) {
      setWaitingForUserType(true);
    }
  }, [userType, waitingForUserType]);

  useEffect(() => {
    // Wait for userType to be determined before making any API calls
    if (!userType) {
      // Poll localStorage every 100ms for a short time to catch userType if it's being set
      const checkInterval = setInterval(() => {
        const storedType = getUserType();
        if (storedType) {
          clearInterval(checkInterval);
        }
      }, 100);
      
      // Stop polling after 2 seconds
      setTimeout(() => {
        clearInterval(checkInterval);
        if (!getUserType()) {
          console.warn("[Dashboard] UserType still not available after 2 seconds");
        }
      }, 2000);
      
      return () => clearInterval(checkInterval);
    }
    
    // Only fetch doctor data if explicitly a doctor and we don't have doctor data
    if (userType === "doctor" && !me) {
      dispatch(fetchDoctorMe());
    } else if (isSecretary) {
    } else if (me) {
    }
  }, [dispatch, me, isSecretary, userType]);

  // Fetch appointment types and schedules (per clinic) when doctor profile is loaded (required for appointment creation)
  useEffect(() => {
    if (!me || isSecretary) return;
    setRequirementsLoaded(false);
    let cancelled = false;
    const load = async () => {
      try {
        const typesRes = await api.get("/appointment-types/me");
        if (cancelled) return;
        const typesList = typesRes?.data?.data?.appointmentTypes ?? typesRes?.data?.appointmentTypes ?? typesRes?.data?.data ?? typesRes?.data ?? [];
        setAppointmentTypes(Array.isArray(typesList) ? typesList : []);

        // Working hours are per clinic: fetch clinics then schedules for each clinic
        const clinicsRes = await api.get("/doctors/me/clinics");
        if (cancelled) return;
        const rawClinics = clinicsRes?.data?.data?.clinics ?? clinicsRes?.data?.clinics ?? clinicsRes?.data;
        const clinicsList = Array.isArray(rawClinics) ? rawClinics : (rawClinics && typeof rawClinics === "object" && !Array.isArray(rawClinics) ? [] : []);

        let allSchedules = [];
        if (clinicsList.length > 0) {
          const results = await Promise.all(
            clinicsList.map((clinic) => {
              const cid = clinic?._id ?? clinic;
              if (!cid) return Promise.resolve([]);
              return api
                .get(`/doctors/me/clinics/${cid}/schedules`)
                .then((r) => {
                  const list = r?.data?.data?.schedules ?? r?.data?.schedules ?? r?.data?.data ?? r?.data ?? [];
                  return Array.isArray(list) ? list : [];
                })
                .catch(() => []);
            })
          );
          if (!cancelled) allSchedules = results.flat();
        }
        // Fallback: if no schedules from clinic-scoped API, try legacy GET /schedules/me (returns all schedules; count those with a clinic)
        if (!cancelled && allSchedules.length === 0) {
          try {
            const schedRes = await api.get("/schedules/me");
            const legacy = schedRes?.data?.data?.schedules ?? schedRes?.data?.schedules ?? schedRes?.data?.data ?? schedRes?.data ?? [];
            const list = Array.isArray(legacy) ? legacy : [];
            const withClinic = list.filter((s) => s?.clinic || s?.clinicId);
            if (withClinic.length > 0) allSchedules = withClinic;
          } catch (_) {}
        }
        if (!cancelled) setSchedulesFromClinics(allSchedules);
      } catch {
        if (!cancelled) {
          setAppointmentTypes([]);
          setSchedulesFromClinics([]);
        }
      } finally {
        if (!cancelled) setRequirementsLoaded(true);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [me, isSecretary]);

  // Exact requirements for "profile complete" (all must be true to hide the incomplete message)
  const profileRequirements = useMemo(() => {
    if (isSecretary || !me) return null;
    const hasText = (v) => typeof v === "string" && v.trim().length > 0;
    const hasArray = (v) => Array.isArray(v) && v.length > 0;
    const profile = me?.profile || me;
    const profession = profile?.profession ?? me?.profession ?? "";
    const biography = profile?.biography ?? me?.biography ?? "";
    const languages = profile?.languages ?? me?.languages ?? [];
    return {
      profession: hasText(profession),
      biography: hasText(biography),
      languages: hasArray(languages),
      appointmentTypes: appointmentTypes.length > 0,
      workingHoursInClinics: schedulesFromClinics.length > 0,
    };
  }, [me, isSecretary, appointmentTypes.length, schedulesFromClinics.length]);

  const needsProfile = useMemo(() => {
    if (isSecretary) return false;
    if (!me) return true;
    if (!requirementsLoaded) return false; // don't show incomplete until we've loaded types + schedules
    if (!profileRequirements) return true;
    const allMet =
      profileRequirements.profession &&
      profileRequirements.biography &&
      profileRequirements.languages &&
      profileRequirements.appointmentTypes &&
      profileRequirements.workingHoursInClinics;
    return !allMet;
  }, [me, isSecretary, requirementsLoaded, profileRequirements]);

  const missingRequirements = useMemo(() => {
    if (!profileRequirements || !needsProfile) return [];
    const list = [];
    if (!profileRequirements.profession) list.push(d.missingProfession || "Especialidad (profession)");
    if (!profileRequirements.biography) list.push(d.missingBiography || "Biografía (biography)");
    if (!profileRequirements.languages) list.push(d.missingLanguages || "Al menos un idioma (languages)");
    if (!profileRequirements.appointmentTypes) list.push(d.missingAppointmentTypes || "Al menos un tipo de cita");
    if (!profileRequirements.workingHoursInClinics) list.push(d.missingWorkingHours || "Horarios de trabajo en al menos una clínica");
    return list;
  }, [profileRequirements, needsProfile, d]);

  // Error handling - if userType is still not available after waiting, show error
  if (!userType && waitingForUserType) {
    const checkUserType = getUserType();
    if (!checkUserType) {
      // Still no userType after waiting - show error with fallback
      return (
        <div className="flex min-h-[60vh] items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white/90 p-8 text-center shadow-xl">
            <div className="text-5xl mb-4">⚠️</div>
            <h1 className="mb-2 text-2xl font-bold" style={{ color: "#1C1C1E" }}>
              {d.errorLoading}
            </h1>
            <p className="mb-6 text-sm" style={{ color: "#555" }}>
              {d.errorMessage}
            </p>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-3 rounded-lg text-sm font-medium transition-colors"
                style={{
                  backgroundColor: "#70C1E3",
                  color: "#1C1C1E",
                }}
              >
                {d.reloadPage}
              </button>
              <button
                onClick={() => navigate("/login")}
                className="px-6 py-3 rounded-lg text-sm font-medium transition-colors"
                style={{
                  backgroundColor: "#F9FAFB",
                  color: "#1C1C1E",
                  border: "1px solid #E5E7EB",
                }}
              >
                {d.backToLogin}
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  const showProfileLoading = userType === "doctor" && loading;
  const showCompleteProfile = userType === "doctor" && !loading && requirementsLoaded && needsProfile;

  return (
    <div className="relative h-full">
      <div
        className={
          showCompleteProfile ? "pointer-events-none blur-sm h-full" : "h-full"
        }
      >
        <DoctorCalendar doctorId="<DOCTOR_ID_FROM_AUTH>" />
      </div>
      {showProfileLoading && (
        <div className="absolute inset-0 flex items-center justify-center p-4 bg-white/80 z-10">
          <div className="w-full max-w-sm rounded-lg bg-white px-8 py-12 text-center shadow-2xl flex flex-col items-center gap-4">
            <div
              className="w-12 h-12 rounded-full border-4 border-gray-200 border-t-[#70C1E3] animate-spin"
              aria-hidden
            />
            <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
              {d.loadingProfile}
            </p>
          </div>
        </div>
      )}
      {showCompleteProfile && (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-lg bg-white/95 px-8 py-12 text-center shadow-2xl">
            <h2 className="mb-2 text-xl font-bold" style={{ color: "#1C1C1E" }}>
              {d.completeProfileTitle}
            </h2>
            <p className="mb-6 text-sm" style={{ color: "#555" }}>
              {d.completeProfileMessage}
            </p>
            {missingRequirements.length > 0 && (
              <ul className="mb-6 text-left text-sm list-disc pl-5 space-y-1" style={{ color: "#555" }}>
                {missingRequirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => navigate("/perfil")}
              className="w-full rounded-full py-3 font-semibold transition-opacity hover:opacity-90 shadow-md"
              style={{ backgroundColor: "#70C1E3", color: "#1C1C1E" }}
            >
              {d.goToProfile}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
