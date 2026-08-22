import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch } from "react-redux";
import { useTranslation } from "../../hooks/useTranslation";
import { requestPasswordReset, resetPassword } from "../../redux/slices/authSlice";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import { isValidEmail, getUserFacingErrorMessage } from "../../utils/errorMessages";
import { validatePasswordStrength } from "../../utils/helpers";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const fp = t.forgotPassword || {};
  const c = t.common || {};
  // Honor the role picked on the login screen so it isn't re-selected here.
  const [userType, setUserType] = useState(
    location.state?.userType === "secretary" ? "secretary" : "doctor",
  );
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [phase, setPhase] = useState("email"); // 'email' | 'reset' | 'done'
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const sendResetCode = async () => {
    if (!email) return;
    if (!isValidEmail(email)) {
      setIsError(true);
      setMessage(fp.invalidEmail);
      return;
    }
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      await dispatch(requestPasswordReset({ email, userType })).unwrap();
      setPhase("reset");
      setMessage(fp.emailSent);
    } catch (err) {
      const errMsg = typeof err === "string" ? err : getUserFacingErrorMessage(err, fp.error);
      setIsError(true);
      setMessage(errMsg || fp.error);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!code) {
      setIsError(true);
      setMessage(fp.codeRequired);
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      setIsError(true);
      setMessage(strength.message);
      return;
    }
    if (password !== passwordConfirm) {
      setIsError(true);
      setMessage(fp.passwordMismatch);
      return;
    }
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      await dispatch(
        resetPassword({ resetCode: code, password, passwordConfirm, userType }),
      ).unwrap();
      setPhase("done");
      setMessage(fp.success);
    } catch (err) {
      const errMsg = typeof err === "string" ? err : getUserFacingErrorMessage(err, fp.error);
      setIsError(true);
      setMessage(errMsg || fp.error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      className="min-h-screen w-full flex items-center justify-center px-4"
      style={{
        background: 'linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))'
      }}
    >
      {/* Main Card Container - 1/3 width */}
      <div className="w-full max-w-[400px] bg-white rounded-2xl shadow-xl p-8 md:p-12 lg:p-16">
        {/* Header */}
        <div className="text-center mb-8 max-w-lg mx-auto">
        {phase !== "email" && (
          <button
            onClick={() => setPhase("email")}
              className="mb-4 text-left flex items-center gap-1 transition-colors"
              style={{ color: '#70C1E3' }}
              onMouseEnter={(e) => e.target.style.color = '#2563EB'}
              onMouseLeave={(e) => e.target.style.color = '#70C1E3'}
          >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              {fp.back}
          </button>
        )}
          <div className="flex justify-center mb-4">
            <div 
              className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'rgba(112, 193, 227, 0.2)' }}
            >
              <svg
                className="w-6 h-6"
                style={{ color: '#70C1E3' }}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
                />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: '#1C1C1E' }}>
            {fp.title}
        </h1>
          <p className="text-sm" style={{ color: '#555' }}>
          {phase === "email" ? fp.stepEmail : phase === "reset" ? fp.stepReset : fp.stepDone}
        </p>
        </div>

        {message && (
          <div className="mb-4 text-center">
            <p
              className="text-sm"
              style={{ color: isError ? '#EF4444' : phase === "done" ? '#34B233' : '#70C1E3' }}
            >
              {message}
            </p>
          </div>
        )}

        {phase === "email" && (
          <form onSubmit={(e) => { e.preventDefault(); sendResetCode(); }} noValidate className="space-y-5 max-w-lg mx-auto">
            {/* User Type Selection */}
            <div className="flex gap-4 mb-2">
              <button
                type="button"
                onClick={() => setUserType("doctor")}
                className="flex-1 py-3 px-4 rounded-xl font-semibold transition-all"
                style={{
                  backgroundColor:
                    userType === "doctor" ? "#70C1E3" : "rgba(112, 193, 227, 0.1)",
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
                    userType === "secretary" ? "#70C1E3" : "rgba(112, 193, 227, 0.1)",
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
              placeholder={fp.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              icon={
                <svg
                  className="w-5 h-5"
                  style={{ color: '#9ca3af' }}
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
            />
            <Button
              type="submit"
              disabled={!email || loading}
              variant="secondary"
              fullWidth
              className="mt-6"
            >
              {loading ? (t.common?.loading || "...") : `${fp.sendCode} →`}
            </Button>
          </form>
        )}

        {phase === "reset" && (
          <form onSubmit={(e) => { e.preventDefault(); handleForgotPassword(); }} noValidate className="space-y-5 max-w-lg mx-auto">
            <Input
              placeholder={fp.codePlaceholder}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Input
              type={showPassword ? "text" : "password"}
              placeholder={fp.newPasswordPlaceholder}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              icon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="cursor-pointer transition-colors"
                  style={{ color: '#9ca3af' }}
                  onMouseEnter={(e) => e.target.style.color = '#1C1C1E'}
                  onMouseLeave={(e) => e.target.style.color = '#9ca3af'}
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              }
              iconPosition="right"
              iconClickable={true}
            />
            <Input
              type={showPasswordConfirm ? "text" : "password"}
              placeholder={fp.confirmPasswordPlaceholder}
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              icon={
                <button
                  type="button"
                  onClick={() => setShowPasswordConfirm(!showPasswordConfirm)}
                  className="cursor-pointer transition-colors"
                  style={{ color: '#9ca3af' }}
                  onMouseEnter={(e) => e.target.style.color = '#1C1C1E'}
                  onMouseLeave={(e) => e.target.style.color = '#9ca3af'}
                >
                  {showPasswordConfirm ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              }
              iconPosition="right"
              iconClickable={true}
            />
            <Button
              type="submit"
              disabled={!code || !password || !passwordConfirm || loading}
              variant="secondary"
              fullWidth
              className="mt-6"
            >
              {loading ? (t.common?.loading || "...") : `${fp.resetPassword} →`}
            </Button>
          </form>
        )}

        {phase === "done" && (
          <div className="text-center max-w-lg mx-auto">
            <div className="mb-6">
              <div 
                className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ backgroundColor: 'rgba(52, 178, 51, 0.2)' }}
              >
                <svg
                  className="w-8 h-8"
                  style={{ color: '#34B233' }}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <p className="font-semibold mb-4" style={{ color: '#34B233' }}>
              {fp.stepDone}
            </p>
            </div>
            <Button
              onClick={() => navigate("/login")}
              variant="secondary"
              fullWidth
            >
              {fp.signIn} →
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
