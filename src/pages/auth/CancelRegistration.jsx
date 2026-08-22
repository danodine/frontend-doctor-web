import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../utils/axiosInstance";
import { useTranslation } from "../../hooks/useTranslation";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

/**
 * Public landing page for the "cancel this registration" link emailed with the
 * verification code. It reads ?type=&token=, calls the backend to hard-delete
 * the pending account, and reports the result so the user can register again.
 */
export default function CancelRegistration() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const cr = t.cancelRegistration || {};
  const [params] = useSearchParams();
  const type = params.get("type");
  const token = params.get("token");

  const [status, setStatus] = useState("working"); // 'working' | 'done' | 'error'
  const [message, setMessage] = useState("");

  useEffect(() => {
    const validType = type === "doctor" || type === "secretary";
    if (!validType || !token) {
      setStatus("error");
      setMessage(cr.invalidLink || "Enlace de cancelación inválido o incompleto.");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.post(`/auth/${type}/cancel-registration`, { token });
        if (cancelled) return;
        setStatus("done");
        setMessage(
          data?.message ||
            cr.success ||
            "Registro cancelado. Ese correo ya está libre para volver a registrarte.",
        );
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setMessage(
          getUserFacingErrorMessage(
            err,
            cr.error || "No se pudo cancelar el registro. Intenta con el enlace más reciente.",
          ),
        );
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, token]);

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4"
      style={{ backgroundColor: "#F7FAFC" }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-md"
        style={{ border: "1px solid #E5E7EB" }}
      >
        <h1 className="mb-3 text-xl font-semibold" style={{ color: "#1C1C1E" }}>
          {cr.title || "Cancelar registro"}
        </h1>

        {status === "working" && (
          <p className="text-sm" style={{ color: "#555" }}>
            {cr.working || "Procesando tu solicitud…"}
          </p>
        )}

        {status !== "working" && (
          <p
            className="text-sm"
            style={{ color: status === "error" ? "#B42318" : "#1C7C54" }}
          >
            {message}
          </p>
        )}

        <button
          type="button"
          onClick={() => navigate("/signup")}
          className="mt-6 w-full rounded-lg px-4 py-2 text-sm font-medium text-white"
          style={{ backgroundColor: "#70C1E3" }}
        >
          {cr.registerAgain || "Volver a registrarme"}
        </button>
        <button
          type="button"
          onClick={() => navigate("/login")}
          className="mt-3 w-full text-sm"
          style={{ color: "#555" }}
        >
          {cr.backToLogin || "Ir a iniciar sesión"}
        </button>
      </div>
    </div>
  );
}
