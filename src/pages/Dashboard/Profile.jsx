import React, { useEffect } from "react";
import { useSelector } from "react-redux";
import DoctorProfile from "./DoctorProfile";
import SecretaryProfile from "./SecretaryProfile";
import { getUserType } from "../../utils/tokenStorage";
import { useTranslation } from "../../hooks/useTranslation";

export default function Profile() {
  const { t } = useTranslation();
  const p = t.profile || {};
  const authUser = useSelector((s) => s.auth.user);
  const userTypeFromState = useSelector((s) => s.auth.userType);
  const userTypeFromUser = useSelector((s) => s.auth.user?.type);
  const userTypeFromAuthUser = authUser?.type;
  const userRoleFromAuthUser = authUser?.role;
  
  // Read from localStorage as fallback
  const userTypeFromStorage = getUserType();
  
  // Try all sources, with localStorage as fallback
  const userType = userTypeFromState || userTypeFromUser || userTypeFromAuthUser || userTypeFromStorage;
  
  // Check multiple sources to determine if user is a secretary
  const isSecretary = userType === "secretary" || userTypeFromAuthUser === "secretary" || userRoleFromAuthUser === "secretary";
  
  // Debug logging on mount and updates
  useEffect(() => {
  }, [userTypeFromState, userTypeFromUser, userTypeFromAuthUser, userRoleFromAuthUser, userTypeFromStorage, userType, isSecretary, authUser]);
  
  // Wait for user type to be determined
  if (!userType && !authUser) {
  return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-sm" style={{ color: "#555" }}>
          {p.loadingProfile}
      </div>
    </div>
  );
  }
  
  // Route to the appropriate profile component
  if (isSecretary) {
    return <SecretaryProfile />;
  }
  
  // Default to doctor profile
  return <DoctorProfile />;
}
