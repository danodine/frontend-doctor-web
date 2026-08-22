import React, { useState, useEffect, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";
import {
  signupDoctor,
  signupSecretary,
  clearSignupDoctorError,
  clearSignupSecretaryError,
} from "../../redux/slices/authSlice";
import { useTranslation } from "../../hooks/useTranslation";
import Button from "../../components/ui/Button";
import Toast, { useToast } from "../../components/ui/Toast";
import Input from "../../components/ui/Input";
import api from "../../utils/axiosInstance";
import { validatePasswordStrength } from "../../utils/helpers";
import { LEGAL_URLS } from "../../constants/config";
import { isValidEmail, EMAIL_INVALID_MESSAGE } from "../../utils/errorMessages";

export default function SignupDoctor() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast, showToast, hideToast } = useToast();
  const { t } = useTranslation();
  const sd = t.signupDoctor || {};
  const c = t.common || {};

  const { loading, error } = useSelector((state) => state.auth);
  // Honor the role picked on the login screen ("crear cuenta" passes it via
  // navigation state) so the user doesn't have to re-select it here.
  const [userType, setUserType] = useState(
    location.state?.userType === "secretary" ? "secretary" : "doctor",
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  // Consent (GDPR Art. 7) — required to register.
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [emailCheckStatus, setEmailCheckStatus] = useState(null); // null | 'checking' | 'available' | 'unavailable'
  const [emailCheckError, setEmailCheckError] = useState(null);
  const [isCheckingEmailOnSubmit, setIsCheckingEmailOnSubmit] = useState(false);

  const checkEmailAvailability = useCallback(async (emailToCheck) => {
    const trimmed = emailToCheck?.trim();
    if (!trimmed) {
      setEmailCheckStatus(null);
      setEmailCheckError(null);
      return;
    }
    setEmailCheckStatus("checking");
    setEmailCheckError(null);
    try {
      const { data } = await api.post("/auth/check-email", { email: trimmed });
      const inUse = data?.data?.inUse ?? data?.inUse ?? false;
      const available = !inUse;
      setEmailCheckStatus(available ? "available" : "unavailable");
      if (!available) setEmailCheckError("Este correo ya está registrado.");
    } catch (err) {
      // 404 = endpoint not implemented (e.g. production); don't block the user
      const is404 = err?.response?.status === 404;
      setEmailCheckStatus(null);
      setEmailCheckError(null);
    }
  }, []);

  // Clear email check when user changes email
  useEffect(() => {
    if (!email?.trim()) {
      setEmailCheckStatus(null);
      setEmailCheckError(null);
    }
  }, [email]);

  // Clear errors on mount and when user type changes
  useEffect(() => {
    if (userType === "doctor") {
    dispatch(clearSignupDoctorError());
      setPhone(""); // Clear phone when switching to doctor
    } else {
      dispatch(clearSignupSecretaryError());
    }
  }, [dispatch, userType]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Clear previous errors
    if (userType === "doctor") {
      dispatch(clearSignupDoctorError());
    } else {
      dispatch(clearSignupSecretaryError());
    }

    // Basic validation
    if (!fullName?.trim()) {
      showToast("Por favor ingresa tu nombre completo", "error");
      return;
    }

    if (!email?.trim()) {
      showToast("Por favor ingresa tu correo electrónico", "error");
      return;
    }

    if (!isValidEmail(email)) {
      showToast(EMAIL_INVALID_MESSAGE, "error");
      return;
    }

    if (userType === "secretary" && phone?.trim() && phone.replace(/\D/g, "").length < 7) {
      showToast("El teléfono debe tener al menos 7 dígitos.", "error");
      return;
    }

    if (!password) {
      showToast("Por favor ingresa una contraseña", "error");
      return;
    }

    const pwdValidation = validatePasswordStrength(password);
    if (!pwdValidation.valid) {
      showToast(pwdValidation.message || "La contraseña debe tener al menos 8 caracteres, un número y un carácter especial.", "error");
      return;
    }

    if (email?.trim()) {
      const trimmed = email.trim();
      setEmailCheckStatus("checking");
      setIsCheckingEmailOnSubmit(true);
      try {
        const { data } = await api.post("/auth/check-email", { email: trimmed });
        const inUse = data?.data?.inUse ?? data?.inUse ?? false;
        if (inUse) {
          showToast("Este correo ya está registrado.", "error");
          setEmailCheckStatus("unavailable");
          setEmailCheckError("Este correo ya está registrado.");
          return;
        }
        setEmailCheckStatus("available");
      } catch (err) {
        // 404 or other error = endpoint missing or unavailable; proceed with signup (backend will reject if email taken)
        setEmailCheckStatus(null);
      } finally {
        setIsCheckingEmailOnSubmit(false);
      }
    }

    if (password !== passwordConfirm) {
      showToast("Las contraseñas no coinciden", "error");
      return;
    }

    if (userType === "secretary" && !phone?.trim()) {
      showToast("El teléfono es requerido para secretarias", "error");
      return;
    }

    if (!acceptedTerms || !acceptedPrivacy) {
      showToast("Debes aceptar los Términos del servicio y la Política de privacidad.", "error");
      return;
    }

    const signupData = {
      fullName: fullName.trim(),
      email: email.trim(),
      password,
      passwordConfirm,
      acceptedTerms,
      acceptedPrivacy,
      ...(userType === "secretary" && { phone: phone.trim() }),
    };

    try {
      if (userType === "doctor") {
        await dispatch(signupDoctor(signupData)).unwrap();
      } else {
        await dispatch(signupSecretary(signupData)).unwrap();
      }
      // Account created but not usable yet — a verification code was emailed.
      navigate("/verify-email", {
        state: { email: signupData.email, userType },
        replace: true,
      });
    } catch (err) {
      console.error("Signup error:", err);
    }
  };

  const currentError =
    userType === "doctor" ? error.signupDoctor : error.signupSecretary;
  const currentLoading =
    userType === "doctor" ? loading.signupDoctor : loading.signupSecretary;
  const passwordValidation = password ? validatePasswordStrength(password) : null;
  const passwordFieldError = passwordValidation && !passwordValidation.valid ? passwordValidation.message : null;

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4"
      style={{
        background:
          "linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))",
      }}
    >
      {/* Main Card Container - 1/3 width */}
      <div className="w-full max-w-[400px] bg-white rounded-2xl shadow-xl p-8 md:p-12 lg:p-16">
        {/* Header */}
        <div className="text-center mb-8 max-w-lg mx-auto">
          <div className="flex justify-center mb-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ backgroundColor: "rgba(112, 193, 227, 0.2)" }}
            >
              <svg
                className="w-6 h-6"
                style={{ color: "#70C1E3" }}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "#1C1C1E" }}>
            {sd.title}
        </h1>
          <p className="text-sm" style={{ color: "#555" }}>
            {sd.subtitle}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-5 max-w-lg mx-auto">
          {/* User Type Selection */}
          <div className="flex gap-4 mb-2">
            <button
              type="button"
              onClick={() => setUserType("doctor")}
              className="flex-1 py-3 px-4 rounded-xl font-semibold transition-all"
              style={{
                backgroundColor:
                  userType === "doctor"
                    ? "#70C1E3"
                    : "rgba(112, 193, 227, 0.1)",
                color: userType === "doctor" ? "#1C1C1E" : "#555",
                border:
                  userType === "doctor"
                    ? "2px solid #70C1E3"
                    : "2px solid transparent",
              }}
            >
              {sd.doctor}
            </button>
            <button
              type="button"
              onClick={() => setUserType("secretary")}
              className="flex-1 py-3 px-4 rounded-xl font-semibold transition-all"
              style={{
                backgroundColor:
                  userType === "secretary"
                    ? "#70C1E3"
                    : "rgba(112, 193, 227, 0.1)",
                color: userType === "secretary" ? "#1C1C1E" : "#555",
                border:
                  userType === "secretary"
                    ? "2px solid #70C1E3"
                    : "2px solid transparent",
              }}
            >
              {sd.secretary}
            </button>
          </div>

          {currentError && (
            <div
              className="text-sm text-center py-2 px-3 rounded-lg"
              style={{ color: "#B91C1C", backgroundColor: "rgba(185, 28, 28, 0.08)" }}
              role="alert"
            >
              {typeof currentError === "string" ? currentError : currentError?.message || "Ocurrió un error. Por favor, intenta nuevamente."}
            </div>
          )}

          <Input
            placeholder={sd.fullNamePlaceholder}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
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
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            }
            iconPosition="right"
          />

          <div className="relative">
            <Input
              type="email"
              placeholder={sd.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => email?.trim() && checkEmailAvailability(email)}
              disabled={emailCheckStatus === "checking"}
              error={
                emailCheckStatus === "unavailable"
                  ? (emailCheckError || sd.emailAlreadyRegistered)
                  : null
              }
              icon={
                emailCheckStatus === "checking" ? (
                  <svg className="w-5 h-5 animate-spin" style={{ color: "#70C1E3" }} fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                ) : (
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
                )
              }
              iconPosition="right"
            />
            {emailCheckStatus === "checking" && (
              <p className="mt-1 text-xs" style={{ color: "#70C1E3" }}>
                {sd.checkingEmail ?? "Verificando correo..."}
              </p>
            )}
          </div>

          {userType === "secretary" && (
          <Input
              type="tel"
              placeholder={sd.phonePlaceholder}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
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
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
              }
              iconPosition="right"
            />
          )}

          <Input
            type={showPassword ? "text" : "password"}
            placeholder={sd.passwordPlaceholder}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
            error={passwordFieldError}
          />
          <p className="text-xs -mt-1" style={{ color: "#6B7280" }}>
            {sd.passwordRequirements}
          </p>

          <Input
            type={showPasswordConfirm ? "text" : "password"}
            placeholder={sd.confirmPasswordPlaceholder}
            value={passwordConfirm}
            onChange={(e) => setPasswordConfirm(e.target.value)}
            icon={
              <button
                type="button"
                onClick={() => setShowPasswordConfirm(!showPasswordConfirm)}
                className="cursor-pointer transition-colors"
                style={{ color: "#9ca3af" }}
                onMouseEnter={(e) => (e.target.style.color = "#1C1C1E")}
                onMouseLeave={(e) => (e.target.style.color = "#9ca3af")}
              >
                {showPasswordConfirm ? (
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
            error={
              passwordConfirm && password !== passwordConfirm
                ? (t.signupUser?.passwordMismatch || "Las contraseñas no coinciden")
                : null
            }
          />

          {(currentLoading || isCheckingEmailOnSubmit) && (
            <div className="flex justify-center py-2">
              <div
                className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin"
                style={{ borderColor: "#70C1E3" }}
              ></div>
            </div>
          )}

          {/* Consent (GDPR Art. 7) */}
          <div className="mt-4 space-y-2 text-left">
            <label className="flex items-start gap-2 text-sm" style={{ color: "#374151" }}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Acepto los{" "}
                <a href={LEGAL_URLS.terms} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "#2563EB" }}>
                  Términos del servicio
                </a>.
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm" style={{ color: "#374151" }}>
              <input
                type="checkbox"
                checked={acceptedPrivacy}
                onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                He leído y acepto la{" "}
                <a href={LEGAL_URLS.privacy} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "#2563EB" }}>
                  Política de privacidad
                </a>.
              </span>
            </label>
          </div>

          <Button
            type="submit"
            disabled={
              currentLoading ||
              isCheckingEmailOnSubmit ||
              !acceptedTerms ||
              !acceptedPrivacy ||
              !fullName.trim() ||
              !email.trim() ||
              !password ||
              !passwordConfirm
            }
            variant="secondary"
            fullWidth
            className="mt-6"
          >
            {currentLoading ? sd.creating : isCheckingEmailOnSubmit ? (sd.checkingEmail ?? "Verificando correo...") : `${sd.createAccount} →`}
          </Button>
        </form>

        {/* Divider */}
        <div
          className="mt-6 border-t max-w-lg mx-auto"
          style={{ borderColor: "#CCCCCC" }}
        ></div>

        {/* Footer Links */}
        <div className="mt-6 text-center max-w-lg mx-auto">
        <button
          type="button"
            onClick={() => navigate("/login")}
            className="text-sm transition-colors"
            style={{ color: "#555" }}
            onMouseEnter={(e) => (e.target.style.color = "#70C1E3")}
            onMouseLeave={(e) => (e.target.style.color = "#555")}
          >
            {sd.alreadyHaveAccount}{" "}
            <span className="font-semibold" style={{ color: "#70C1E3" }}>
              {sd.signIn}
            </span>
        </button>
        </div>
      </div>
      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}



