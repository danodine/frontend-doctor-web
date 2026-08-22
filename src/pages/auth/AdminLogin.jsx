// src/pages/auth/AdminLogin.jsx
import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { loginAdmin, clearAdminError } from "../../redux/slices/adminSlice";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import logo from "../../assets/logo.png";
import { useTranslation } from "../../hooks/useTranslation";
import { isValidEmail } from "../../utils/errorMessages";

export default function AdminLogin() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const a = t.admin || {};

  const { admin, token, loading, error } = useSelector((state) => state.admin);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ email: null, password: null });

  useEffect(() => {
    dispatch(clearAdminError("login"));
  }, [dispatch]);

  useEffect(() => {
    if (token && admin) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [token, admin, navigate]);

  const handleLogin = (e) => {
    e.preventDefault();
    const nextErrors = { email: null, password: null };
    if (!email.trim()) {
      nextErrors.email = a.emailRequired;
    } else if (!isValidEmail(email)) {
      nextErrors.email = a.invalidEmail;
    }
    if (!password) {
      nextErrors.password = a.passwordRequired;
    }
    setFieldErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) return;
    dispatch(loginAdmin({ email, password }));
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4"
      style={{
        background:
          "linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))",
      }}
    >
      <div className="w-full max-w-[400px] bg-white rounded-2xl shadow-xl p-8 md:p-12 lg:p-16">
        <div className="text-center mb-8 max-w-lg mx-auto">
          <div className="flex justify-center mb-4">
            <img src={logo} alt="HeiDoctor" className="h-16 w-auto" />
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "#1C1C1E" }}>
            {a.adminLogin}
          </h1>
          <p className="text-sm" style={{ color: "#555" }}>
            {a.adminAccess}
          </p>
        </div>

        <form onSubmit={handleLogin} noValidate className="space-y-5 max-w-lg mx-auto">
          <Input
            type="email"
            placeholder={a.emailPlaceholder}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
            }}
            icon={
              <svg
                className="w-5 h-5"
                style={{ color: "#9ca3af" }}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
            }
            iconPosition="right"
            error={fieldErrors.email || null}
          />

          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              placeholder={a.passwordPlaceholder}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
              }}
              icon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="cursor-pointer transition-colors"
                  style={{ color: "#9ca3af" }}
                  onMouseEnter={(e) => (e.target.style.color = "#1C1C1E")}
                  onMouseLeave={(e) => (e.target.style.color = "#9ca3af")}
                >
                  {showPassword ? (
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              }
              iconPosition="right"
              iconClickable={true}
              error={fieldErrors.password || null}
            />
          </div>

          {error.login && (
            <p className="text-sm text-center" style={{ color: "#DC2626" }}>
              {error.login}
            </p>
          )}

          {loading.login && (
            <div className="flex justify-center py-2">
              <div
                className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin"
                style={{ borderColor: "#70C1E3" }}
              ></div>
            </div>
          )}

          <Button
            type="submit"
            variant="secondary"
            fullWidth
            className="mt-6"
            disabled={loading.login}
          >
            {loading.login ? a.loggingIn : `${a.logIn} →`}
          </Button>
        </form>

        <div className="mt-6 text-center max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => navigate("/login")}
            className="text-sm transition-colors"
            style={{ color: "#555" }}
            onMouseEnter={(e) => (e.target.style.color = "#70C1E3")}
            onMouseLeave={(e) => (e.target.style.color = "#555")}
          >
            {a.backToUserLogin}
          </button>
        </div>
      </div>
    </div>
  );
}
