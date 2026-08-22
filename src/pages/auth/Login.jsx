import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";

import { loginUser, clearLoginError } from "../../redux/slices/authSlice";
import { setLanguage } from "../../redux/slices/languageSlice";
import { setLanguageTo } from "../../utils/helpers";
import { languages } from "../../constants/vars";
import STRINGS from "../../constants/strings";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import logo from "../../assets/logo.png";
import { isValidEmail } from "../../utils/errorMessages";

export default function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const { user, token, loading, error } = useSelector((state) => state.auth);
  const language = useSelector((state) => state.language?.language) || "es";
  const strings = STRINGS[language] || STRINGS.es;
  const t = strings.login || STRINGS.es.login;
  const c = strings.common || STRINGS.es.common || {};
  // EMAIL_NOT_FOUND is the only backend error code that tells us which field is at fault;
  // for everything else the backend doesn't discriminate, so show it as a general message
  // instead of guessing (previously guessed based on whether password was empty).
  const emailBackendError = error?.login?.code === "EMAIL_NOT_FOUND" ? t.emailNotFound : null;
  const genericBackendError =
    error?.login?.code === "EMAIL_NOT_FOUND" ||
    error?.login?.code === "ACCOUNT_PENDING" ||
    error?.login?.code === "ACCOUNT_REJECTED" ||
    error?.login?.code === "ACCOUNT_BLOCKED" ||
    error?.login?.code === "EMAIL_NOT_VERIFIED"
      ? null
      : typeof error?.login === "string"
        ? error.login
        : error?.login?.message || null;
  const currentLanguageLabel = languages.find((l) => l.code === language)?.label ?? "Español";
  const [userType, setUserType] = useState("doctor");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalModalType, setApprovalModalType] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({ email: null, password: null });

  // Show modal when redirected from registration with pending approval
  useEffect(() => {
    if (location.state?.registrationPending) {
      setApprovalModalType("registered");
      setShowApprovalModal(true);
      window.history.replaceState({}, "");
    }
  }, [location.state]);

  // Show modal on 403 login error (blocked / pending / rejected)
  useEffect(() => {
    const code = error?.login?.code;
    if (code === "ACCOUNT_BLOCKED") {
      setApprovalModalType("blocked");
      setShowApprovalModal(true);
    } else if (code === "ACCOUNT_PENDING" || code === "ACCOUNT_REJECTED") {
      setApprovalModalType(code === "ACCOUNT_REJECTED" ? "rejected" : "pending");
      setShowApprovalModal(true);
    }
  }, [error?.login]);

  // Mandatory email verification (S1): redirect straight to the code-entry page
  useEffect(() => {
    if (error?.login?.code === "EMAIL_NOT_VERIFIED") {
      dispatch(clearLoginError());
      navigate("/verify-email", { state: { email, userType }, replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error?.login]);

  const dismissApprovalModal = () => {
    setShowApprovalModal(false);
    setApprovalModalType(null);
    dispatch(clearLoginError());
  };

  useEffect(() => {
    if (error) {
      console.error("[Login] Login error:", {
        error,
        userType,
        email,
        timestamp: new Date().toISOString()
      });
    }
  }, [error, userType, email]);

  useEffect(() => {
    dispatch(clearLoginError());
  }, [dispatch]);

  useEffect(() => {
    dispatch(clearLoginError());
  }, [dispatch, userType]);

  useEffect(() => {
    if (token && user) {
      navigate("/dashboard", { replace: true });
    }
  }, [token, user, navigate]);

  const handleLogin = (e) => {
    e.preventDefault();
    const nextErrors = { email: null, password: null };
    if (!email.trim()) {
      nextErrors.email = t.emailRequired;
    } else if (!isValidEmail(email)) {
      nextErrors.email = t.invalidEmail;
    }
    if (!password) {
      nextErrors.password = t.passwordRequired;
    }
    setFieldErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) return;

    dispatch(loginUser({ email, password, userType }));
  };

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
            <img src={logo} alt="HeiDoctor" className="h-16 w-auto" />
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "#1C1C1E" }}>
            {t.title}
          </h1>
          <p className="text-sm" style={{ color: "#555" }}>
            {c.accessYourAccount}
          </p>
      </div>

      {/* Form */}
        <form onSubmit={handleLogin} noValidate className="space-y-5 max-w-lg mx-auto">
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
              {c.doctor}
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
              {c.secretary}
            </button>
          </div>

          <Input
            type="email"
            placeholder={t.emailPlaceHolder}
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
            error={fieldErrors.email || emailBackendError || null}
          />

          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              placeholder={t.passwordPlaceHolder}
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

          {genericBackendError && (
            <p className="text-sm text-center" style={{ color: "#DC2626" }}>
              {genericBackendError}
            </p>
          )}

          {/* Remember me and Forgot password */}
          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center cursor-pointer">
              {/* <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{
                  accentColor: "#70C1E3",
                  borderColor: "#CCCCCC",
                }}
                className="w-4 h-4 rounded focus:ring-2"
              />
              <span className="ml-2" style={{ color: "#555" }}>
                remember me?
              </span> */}
            </label>
        <button
          type="button"
          onClick={() => navigate("/forgot-password", { state: { userType } })}
              style={{ color: "#70C1E3" }}
              className="hover:opacity-80 transition-opacity"
        >
              {t.forgotPassword}
        </button>
          </div>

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
            {t.logIn} →
          </Button>
        </form>

        {/* Divider */}
        <div
          className="mt-6 border-t max-w-lg mx-auto"
          style={{ borderColor: "#CCCCCC" }}
        ></div>

        {/* Footer Links */}
        <div className="mt-6 text-center max-w-lg mx-auto space-y-3">
        <button
          type="button"
          onClick={() => navigate("/signup", { state: { userType } })}
            className="text-sm transition-colors"
            style={{ color: "#555" }}
            onMouseEnter={(e) => (e.target.style.color = "#70C1E3")}
            onMouseLeave={(e) => (e.target.style.color = "#555")}
        >
            {c.noAccount}{" "}
            <span className="font-semibold" style={{ color: "#70C1E3" }}>
              {c.createAccount}
            </span>
        </button>
        
        {/* Admin Login Button */}
        <div className="pt-2 border-t" style={{ borderColor: "#E5E7EB" }}>
          <button
            type="button"
            onClick={() => navigate("/admin/login")}
            className="text-xs transition-colors flex items-center justify-center gap-2 mx-auto"
            style={{ color: "#6B7280" }}
            onMouseEnter={(e) => {
              e.target.style.color = "#991b1b";
              e.currentTarget.querySelector("svg").style.color = "#991b1b";
            }}
            onMouseLeave={(e) => {
              e.target.style.color = "#6B7280";
              e.currentTarget.querySelector("svg").style.color = "#6B7280";
            }}
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              style={{ color: "#6B7280" }}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
            {c.adminAccess}
          </button>
        </div>
        </div>

        {/* Language and Country Footer */}
        <div
          className="mt-8 pt-6 flex justify-between items-center text-sm max-w-lg mx-auto"
          style={{ borderTopColor: "#CCCCCC" }}
        >
          <div
            className="rounded-full px-4 py-2 font-medium"
            style={{
              backgroundColor: "rgba(112, 193, 227, 0.1)",
              color: "#1C1C1E",
            }}
          >
            Ecuador
        </div>

        <div className="relative">
          <button
            onClick={() => setLangOpen((v) => !v)}
              className="rounded-full px-4 py-2 font-medium transition-colors"
              style={{
                backgroundColor: "rgba(112, 193, 227, 0.1)",
                color: "#1C1C1E",
              }}
              onMouseEnter={(e) =>
                (e.target.style.backgroundColor = "rgba(112, 193, 227, 0.2)")
              }
              onMouseLeave={(e) =>
                (e.target.style.backgroundColor = "rgba(112, 193, 227, 0.1)")
              }
            >
              {t.language}<strong>{currentLanguageLabel}</strong>
          </button>

          {langOpen && (
              <ul
                className="absolute right-0 mt-2 bg-white rounded-lg shadow-lg z-50 border overflow-hidden min-w-[120px]"
                style={{ borderColor: "#CCCCCC" }}
              >
              {languages.map(({ code, label }) => (
                <li key={code}>
                  <button
                    type="button"
                    onClick={() => {
                      setLanguageTo(code);
                      dispatch(setLanguage(code));
                      setLangOpen(false);
                    }}
                      className="px-4 py-2 w-full text-left transition-colors"
                      style={{ color: "#1C1C1E" }}
                      onMouseEnter={(e) =>
                        (e.target.style.backgroundColor =
                          "rgba(112, 193, 227, 0.1)")
                      }
                      onMouseLeave={(e) =>
                        (e.target.style.backgroundColor = "transparent")
                      }
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        </div>
      </div>

      {showApprovalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8">
          <div className="w-full max-w-md rounded-lg bg-white px-8 py-12 shadow-2xl">
            <div className="mb-4 flex justify-center">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-full"
                style={{
                  backgroundColor: approvalModalType === "rejected" || approvalModalType === "blocked"
                    ? "rgba(239, 68, 68, 0.15)"
                    : "rgba(112, 193, 227, 0.2)",
                }}
              >
                {approvalModalType === "blocked" ? (
                  <svg className="h-7 w-7" style={{ color: "#EF4444" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <rect x="5" y="11" width="14" height="10" rx="2" strokeWidth={2} />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0v4" />
                  </svg>
                ) : approvalModalType === "rejected" ? (
                  <svg className="h-7 w-7" style={{ color: "#EF4444" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg className="h-7 w-7" style={{ color: "#70C1E3" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
              </div>
            </div>
            <h2 className="mb-2 text-center text-xl font-bold" style={{ color: "#1C1C1E" }}>
              {approvalModalType === "registered"
                ? t.accountCreatedTitle
                : approvalModalType === "blocked"
                  ? t.accountBlockedTitle
                  : approvalModalType === "rejected"
                    ? t.accountRejectedTitle
                    : t.accountPendingTitle}
            </h2>
            <p className="mb-6 text-center text-sm" style={{ color: "#555" }}>
              {approvalModalType === "blocked"
                ? t.accountBlockedMessage
                : approvalModalType === "rejected"
                  ? t.accountRejectedMessage
                  : t.accountPendingMessage}
            </p>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={dismissApprovalModal}
            >
              {t.understoodButton}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
