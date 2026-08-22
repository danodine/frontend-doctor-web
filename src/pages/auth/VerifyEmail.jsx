import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch } from "react-redux";
import { useTranslation } from "../../hooks/useTranslation";
import { verifyEmail, resendVerification } from "../../redux/slices/authSlice";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

export default function VerifyEmail() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const ve = t.verifyEmail || {};

  const { email, userType } = location.state || {};

  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [verified, setVerified] = useState(false);

  if (!email || !userType) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center px-4"
        style={{
          background:
            "linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))",
        }}
      >
        <div className="w-full max-w-[400px] bg-white rounded-2xl shadow-xl p-8 md:p-12 lg:p-16 text-center">
          <p className="text-sm mb-6" style={{ color: "#555" }}>
            {ve.missingContext}
          </p>
          <Button type="button" variant="secondary" fullWidth onClick={() => navigate("/login")}>
            {ve.goToLogin} →
          </Button>
        </div>
      </div>
    );
  }

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!code) {
      setIsError(true);
      setMessage(ve.codeRequired);
      return;
    }
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      await dispatch(verifyEmail({ email, code, userType })).unwrap();
      setVerified(true);
      setMessage(userType === "doctor" ? ve.successDoctor : ve.successOther);
    } catch (err) {
      const errMsg = typeof err === "string" ? err : getUserFacingErrorMessage(err, ve.error);
      setIsError(true);
      setMessage(errMsg || ve.error);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setMessage("");
    setIsError(false);
    try {
      await dispatch(resendVerification({ email, userType })).unwrap();
      setMessage(ve.codeSent);
    } catch (err) {
      const errMsg = typeof err === "string" ? err : getUserFacingErrorMessage(err, ve.error);
      setIsError(true);
      setMessage(errMsg || ve.error);
    } finally {
      setResending(false);
    }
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
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ backgroundColor: "rgba(112, 193, 227, 0.2)" }}
            >
              <svg className="w-6 h-6" style={{ color: "#70C1E3" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "#1C1C1E" }}>
            {ve.title}
          </h1>
          <p className="text-sm" style={{ color: "#555" }}>
            {ve.subtitle} <span className="font-semibold">{email}</span>
          </p>
        </div>

        {message && (
          <div className="mb-4 text-center">
            <p
              className="text-sm"
              style={{ color: isError ? "#EF4444" : verified ? "#34B233" : "#70C1E3" }}
            >
              {message}
            </p>
          </div>
        )}

        {!verified ? (
          <form onSubmit={handleVerify} noValidate className="space-y-5 max-w-lg mx-auto">
            <Input
              placeholder={ve.codePlaceholder}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button
              type="submit"
              disabled={!code || loading}
              variant="secondary"
              fullWidth
              className="mt-2"
            >
              {loading ? ve.verifying : `${ve.verify} →`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              fullWidth
              disabled={resending}
              onClick={handleResend}
            >
              {resending ? ve.resending : ve.resendCode}
            </Button>
          </form>
        ) : (
          <div className="text-center max-w-lg mx-auto">
            <div className="mb-6">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ backgroundColor: "rgba(52, 178, 51, 0.2)" }}
              >
                <svg className="w-8 h-8" style={{ color: "#34B233" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() =>
                userType === "doctor"
                  ? navigate("/login", { state: { registrationPending: true }, replace: true })
                  : navigate("/dashboard", { replace: true })
              }
            >
              {userType === "doctor" ? ve.goToLogin : t.signupDoctor?.continueToDashboard} →
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
