import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import AppSidebar from '../components/AppSidebar';
import StandaloneVideoCall from '../components/VideoCall/StandaloneVideoCall';
import { useActiveVideoCall } from '../contexts/ActiveVideoCallContext';
import { useTranslation } from '../hooks/useTranslation';
import api from '../utils/axiosInstance';
import { fetchDoctorNotificationCount } from '../redux/slices/notificationsSlice';
import { subscribeToWebPush } from '../utils/webPushClient';
import { PLATFORM } from '../constants/config';
import ReConsentModal from '../components/ReConsentModal';

const PROFILE_PATH = "/perfil";

const NOTIFICATION_COUNT_POLL_MS = PLATFORM.notificationPollMs;

export default function AppLayout() {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const language = useSelector((state) => state.language?.language) || 'es';
  const logoutLoading = useSelector((state) => state.auth?.loading?.logout) ?? false;
  const userType = useSelector((state) => state.auth?.userType) || useSelector((state) => state.auth?.user?.type);
  const authUserId = useSelector((state) => state.auth?.user?._id);
  const isDoctor = userType === 'doctor';
  const { t } = useTranslation();
  const c = t.common || {};
  const dp = t.doctorProfile || {};
  const { activeRoomId, setActiveRoomId, registerLeaveCall } = useActiveVideoCall();

  const [pendingSecretaryCount, setPendingSecretaryCount] = useState(0);
  const [secretaryBannerDismissed, setSecretaryBannerDismissed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  // Doctor "active" gate status ({ documentStatus, isVerified }) for the global
  // status banner shown until their documents are verified.
  const [accountStatus, setAccountStatus] = useState(null);
  const prevAuthUserIdRef = useRef(authUserId);

  // Re-consent gate (GDPR Art. 7): accounts created before consent capture — or
  // when a policy version is bumped — must re-accept before continuing.
  const [consentRequired, setConsentRequired] = useState(false);
  const consentApiBase =
    userType === 'secretary' ? '/secretaries' : userType === 'doctor' ? '/doctors' : null;
  useEffect(() => {
    if (!consentApiBase || !authUserId) return;
    api
      .get(`${consentApiBase}/me`)
      .then(({ data }) => setConsentRequired(Boolean(data?.data?.consentRequired)))
      .catch(() => setConsentRequired(false));
  }, [consentApiBase, authUserId]);

  // Close the off-canvas mobile sidebar on every navigation (e.g. back/forward,
  // or a link tapped somewhere other than the sidebar itself)
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [pathname]);

  // Reset dismissed state when the doctor logs in again (so banner can show after a new login)
  useEffect(() => {
    if (!authUserId) {
      prevAuthUserIdRef.current = null;
      return;
    }
    if (!isDoctor) return;
    const prev = prevAuthUserIdRef.current;
    prevAuthUserIdRef.current = authUserId;
    if (prev !== authUserId) setSecretaryBannerDismissed(false);
  }, [authUserId, isDoctor]);

  useEffect(() => {
    if (!isDoctor) return;
    api.get('/doctors/me/secretary-link-requests')
      .then(({ data }) => {
        const list = data?.data?.linkRequests || data?.linkRequests || [];
        const arr = Array.isArray(list) ? list : [];
        setPendingSecretaryCount(arr.length);
      })
      .catch(() => setPendingSecretaryCount(0));
  }, [isDoctor]);

  // Fetch the doctor's account "active" status for the global banner. Re-runs on
  // navigation so it refreshes right after they upload docs / get verified.
  useEffect(() => {
    if (!isDoctor) return;
    api.get('/doctors/me')
      .then(({ data }) => {
        const d = data?.data?.doctor || data?.data || data?.doctor || {};
        setAccountStatus({
          documentStatus: d.documentStatus || 'none',
          isVerified: !!d.isVerified,
        });
      })
      .catch(() => {});
  }, [isDoctor, pathname]);

  // Register this browser for Web Push once a doctor/secretary is in the portal
  // (S5). Best-effort: asks for notification permission and stores the browser
  // subscription server-side so notify.js can reach it. No-op if unsupported or
  // permission is denied.
  useEffect(() => {
    if (userType === 'doctor' || userType === 'secretary') {
      subscribeToWebPush();
    }
  }, [userType]);

  // Poll doctor notification unread count for sidebar badge
  useEffect(() => {
    if (!isDoctor) return;
    dispatch(fetchDoctorNotificationCount());
    const interval = setInterval(() => {
      dispatch(fetchDoctorNotificationCount());
    }, NOTIFICATION_COUNT_POLL_MS);
    return () => clearInterval(interval);
  }, [dispatch, isDoctor]);

  const showSecretaryBanner = isDoctor && pendingSecretaryCount > 0 && !secretaryBannerDismissed;

  return (
    <>
    <ReConsentModal
      open={consentRequired}
      apiBase={consentApiBase}
      language={language}
      onAccepted={() => setConsentRequired(false)}
    />
    <div
      className="h-screen overflow-hidden"
      style={{
        background:
          "linear-gradient(135deg, rgba(81, 232, 239, 0.66), rgba(67, 144, 246, 0.2), rgba(108, 166, 244, 0.66))",
      }}
    >
      <div className="flex h-full gap-2 p-2 lg:gap-4 lg:p-4">
        <AppSidebar mobileOpen={mobileSidebarOpen} onCloseMobile={() => setMobileSidebarOpen(false)} />
        <div className="flex-1 min-w-0 overflow-hidden relative flex flex-col">
          {/* Mobile-only top bar: hamburger trigger for the off-canvas sidebar */}
          <div className="lg:hidden flex items-center gap-3 mb-2 rounded-2xl bg-white/90 shadow-xl px-3 py-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="p-2 rounded-xl hover:bg-black/5 flex-shrink-0"
              aria-label={c.expandSidebar || 'Abrir menú'}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-sm font-semibold text-gray-800 truncate">HeiDoctor</span>
          </div>
          {/* Doctor "active" status banner — visible on every page until their
              documents are verified (and they become visible to patients). */}
          {isDoctor && accountStatus && !accountStatus.isVerified && (() => {
            const es = language !== 'en';
            const st = accountStatus.documentStatus;
            const rejected = st === 'rejected';
            const pending = st === 'pending';
            const message = pending
              ? (es
                  ? 'Tus documentos están en revisión. Aún no eres visible para los pacientes.'
                  : 'Your documents are under review. You are not visible to patients yet.')
              : rejected
              ? (es
                  ? 'Tus documentos fueron rechazados. Vuelve a subirlos en tu perfil para activar tu cuenta.'
                  : 'Your documents were rejected. Re-upload them in your profile to activate your account.')
              : (es
                  ? 'Tu cuenta aún no está activa. Sube tus documentos en tu perfil para ser visible para los pacientes.'
                  : 'Your account is not active yet. Upload your documents in your profile to become visible to patients.');
            return (
              <button
                type="button"
                onClick={() => navigate('/perfil')}
                className="mb-2 w-full text-left rounded-xl border px-4 py-2.5 text-sm shadow-sm flex-shrink-0 hover:opacity-95"
                style={{
                  backgroundColor: rejected ? 'rgba(153,27,27,0.08)' : 'rgba(245,158,11,0.12)',
                  borderColor: rejected ? '#FCA5A5' : '#FDE68A',
                  color: rejected ? '#991B1B' : '#92400E',
                }}
              >
                <span className="font-semibold">
                  {es ? 'Cuenta inactiva' : 'Account inactive'}:
                </span>{' '}
                {message}{' '}
                <span className="underline font-medium">
                  {es ? 'Ir a Documentos →' : 'Go to Documents →'}
                </span>
              </button>
            );
          })()}

          {/* Page content (Citas, calendar, etc.). Video calls are joined from
              Citas/calendar and render as a global full-screen overlay below. */}
          <div
            key={`${pathname}-${language}`}
            className="flex-1 min-h-0 overflow-y-auto animate-page-transition scrollbar-hide"
          >
            <Outlet />
          </div>
        </div>
      </div>

      {/* Active video call: a single global instance shown over the whole app
          whenever a call is joined (there's no longer a dedicated tab). It
          renders its own full-screen modal + controls. */}
      {activeRoomId && (
        <StandaloneVideoCall
          roomId={activeRoomId}
          onRoomDeleted={() => setActiveRoomId(null)}
          onClose={() => setActiveRoomId(null)}
          onLeaveCall={registerLeaveCall}
        />
      )}

      {showSecretaryBanner && (
        <div
          className="fixed top-4 right-4 z-50 flex items-center gap-3 rounded-xl border px-4 py-2.5 shadow-md max-w-sm"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.97)',
            borderColor: '#E5E7EB',
            color: '#1C1C1E',
          }}
          role="status"
          aria-live="polite"
        >
          <p className="text-sm flex-1 min-w-0">
            {dp.secretaryPendingBannerMessage || 'Tienes solicitudes de secretarias pendientes de aprobar.'}
          </p>
          <a
            href={`${PROFILE_PATH}#secretaries`}
            onClick={(e) => { e.preventDefault(); navigate(`${PROFILE_PATH}#secretaries`); }}
            className="text-sm font-medium flex-shrink-0 whitespace-nowrap"
            style={{ color: '#70C1E3' }}
          >
            {dp.secretaryPendingBannerView || 'Ver'}
          </a>
          <button
            type="button"
            onClick={() => setSecretaryBannerDismissed(true)}
            className="p-1 rounded-lg hover:bg-gray-100 flex-shrink-0 transition-colors"
            aria-label={c.close || 'Cerrar'}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {logoutLoading && (
        <div
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/90"
          aria-live="polite"
          aria-busy="true"
        >
          <div
            className="w-12 h-12 rounded-full border-4 border-gray-200 border-t-[#70C1E3] animate-spin"
            aria-hidden
          />
          <p className="mt-4 text-sm font-medium text-gray-700">
            {c.loggingOut || 'Logging out...'}
          </p>
        </div>
      )}
    </div>
    </>
  );
}
