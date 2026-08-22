// src/pages/Dashboard/Statistics.jsx
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { getUserType } from "../../utils/tokenStorage";
import DoctorStatistics from "./DoctorStatistics";
import SecretaryStatistics from "./SecretaryStatistics";
import { useTranslation } from "../../hooks/useTranslation";

export default function Statistics() {
  const { t } = useTranslation();
  const s = t.statistics || {};
  const c = t.common || {};
  const authUser = useSelector((s) => s.auth.user);
  const userTypeFromState = useSelector((s) => s.auth.userType);
  const [userType, setUserType] = useState(null);

  useEffect(() => {
    // Determine user type from multiple sources
    const determinedType =
      userTypeFromState ||
      authUser?.type ||
      getUserType() ||
      localStorage.getItem("userType");

    setUserType(determinedType);
  }, [userTypeFromState, authUser]);

  // Show loading while determining user type
  if (!userType) {
    return (
      <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
        <div className="flex items-center justify-center h-64">
          <div className="text-sm" style={{ color: "#555" }}>
            {s.loading}
          </div>
        </div>
      </div>
    );
  }

  // Route to appropriate statistics component
  if (userType === "doctor") {
    return <DoctorStatistics />;
  }

  if (userType === "secretary") {
    return <SecretaryStatistics />;
  }

  // Default fallback (shouldn't happen, but just in case)
  return (
    <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
      <div className="rounded-2xl bg-white/90 p-6 shadow-sm">
        <h1 className="text-xl sm:text-2xl font-bold mb-4" style={{ color: "#1C1C1E" }}>
          {c.statistics}
        </h1>
        <p className="text-sm" style={{ color: "#555" }}>
          {s.notAvailable}
        </p>
      </div>
    </div>
  );
}
