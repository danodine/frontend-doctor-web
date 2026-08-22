// M15: web fallback for a shared doctor deep link (holadoc://doctor/:id).
// Public, unauthenticated page — anyone who taps a shared link lands here.
// If they have the app installed, "Abrir en la app" launches it via the
// custom URL scheme; otherwise they see basic doctor info + a download nudge.
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import api from "../../utils/axiosInstance";
import { getProfileImageUrl } from "../../utils/helpers";
import { getSpecialtyLabel } from "../../constants/specialties";

const APP_STORE_URL = import.meta.env.VITE_APP_STORE_URL;
const GOOGLE_PLAY_URL = import.meta.env.VITE_GOOGLE_PLAY_URL;

export default function DoctorPublicProfile() {
  const { id } = useParams();
  const language = useSelector((s) => s.language?.language) || "es";
  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .get(`/doctors/${id}`)
      .then(({ data }) => {
        if (cancelled) return;
        setDoctor(data?.data?.doctor ?? data?.doctor ?? null);
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar la información del médico.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const openInApp = () => {
    window.location.href = `holadoc://doctor/${id}`;
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4"
      style={{
        background:
          "linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))",
      }}
    >
      <div className="w-full max-w-[480px] bg-white rounded-2xl shadow-xl p-8">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-blue-500" />
          </div>
        ) : error || !doctor ? (
          <div className="text-center py-8">
            <p className="text-sm" style={{ color: "#991B1B" }}>
              {error || "Médico no encontrado."}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center text-center mb-6">
              {doctor.profileImageUrl ? (
                <img
                  src={getProfileImageUrl(doctor.profileImageUrl)}
                  alt={doctor.fullName}
                  className="w-20 h-20 rounded-full object-cover mb-3"
                />
              ) : (
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center mb-3 text-xl font-bold"
                  style={{ backgroundColor: "rgba(112, 193, 227, 0.25)", color: "#1C1C1E" }}
                >
                  {(doctor.fullName || "?").split(" ").map((n) => n[0]).join("").slice(0, 2)}
                </div>
              )}
              <h1 className="text-xl font-bold" style={{ color: "#1C1C1E" }}>
                {doctor.fullName}
              </h1>
              <p className="text-sm mt-1" style={{ color: "#555" }}>
                {getSpecialtyLabel(doctor.profession, language)}
                {Array.isArray(doctor.subSpecialties) && doctor.subSpecialties.length > 0
                  ? ` · ${doctor.subSpecialties.join(", ")}`
                  : ""}
              </p>
            </div>

            {Array.isArray(doctor.clinics) && doctor.clinics.length > 0 && (
              <div className="mb-6">
                <h2 className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "#6B7280" }}>
                  Clínicas
                </h2>
                <div className="space-y-2">
                  {doctor.clinics.map((clinic) => (
                    <div
                      key={clinic._id}
                      className="rounded-lg border px-3 py-2 text-sm"
                      style={{ borderColor: "#E5E7EB", color: "#1C1C1E" }}
                    >
                      <div className="font-medium">{clinic.name}</div>
                      {clinic.locationReference && (
                        <div className="text-xs mt-0.5" style={{ color: "#555" }}>
                          {clinic.locationReference}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={openInApp}
              className="w-full rounded-xl py-3 font-semibold text-white shadow-md mb-4"
              style={{
                background: "linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.9))",
              }}
            >
              Abrir en la app HeiDoctor
            </button>

            <div className="text-center">
              <p className="text-xs mb-2" style={{ color: "#555" }}>
                ¿No tienes la app?
              </p>
              {APP_STORE_URL || GOOGLE_PLAY_URL ? (
                <div className="flex justify-center gap-3">
                  {APP_STORE_URL && (
                    <a href={APP_STORE_URL} className="text-sm font-medium" style={{ color: "#70C1E3" }}>
                      Descargar en iOS
                    </a>
                  )}
                  {GOOGLE_PLAY_URL && (
                    <a href={GOOGLE_PLAY_URL} className="text-sm font-medium" style={{ color: "#70C1E3" }}>
                      Descargar en Android
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs" style={{ color: "#555" }}>
                  Busca &quot;HeiDoctor&quot; en App Store o Google Play.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
