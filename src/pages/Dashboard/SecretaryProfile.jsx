import React, { useEffect, useState, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { X, Pencil } from "lucide-react";
import api from "../../utils/axiosInstance";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Toast, { useToast } from "../../components/ui/Toast";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { getInitials, getProfileImageUrl } from "../../utils/helpers";
import AuthedAvatar from "../../components/AuthedAvatar";
import { useTranslation } from "../../hooks/useTranslation";
import {
  fetchSecretaryMe,
  updateSecretaryProfile,
  uploadSecretaryProfilePhoto,
} from "../../redux/slices/secretarySlice";
import { changePassword, requestPasswordChangeCode, logoutUser } from "../../redux/slices/authSlice";
import { validatePasswordStrength } from "../../utils/helpers";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

const DELETION_REASONS = [
  { code: "no_longer_needed", es: "Ya no lo necesito", en: "No longer need it" },
  { code: "not_satisfied", es: "No estoy satisfecho con el servicio", en: "Not satisfied with the service" },
  { code: "privacy", es: "Preocupaciones de privacidad", en: "Privacy concerns" },
  { code: "other", es: "Otro", en: "Other" },
];

export default function SecretaryProfile() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const p = t.profile || {};
  const sp = t.secretaryProfile || {};
  const c = t.common || {};
  const { toast, showToast, hideToast } = useToast();
  const authUser = useSelector((s) => s.auth.user);
  const { me, loading, saving, error } = useSelector((s) => s.secretary);

  const [confirmDialog, setConfirmDialog] = useState(null);
  // Self-service account deletion (GDPR Art. 17) — password-to-confirm.
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteReasonCode, setDeleteReasonCode] = useState("");
  const [deleteReasonText, setDeleteReasonText] = useState("");
  const [deletionLoading, setDeletionLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const profilePhotoInputRef = useRef(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChangePhase, setPasswordChangePhase] = useState("form"); // 'form' | 'code'
  const [passwordChangeCode, setPasswordChangeCode] = useState("");
  const [requestingPasswordCode, setRequestingPasswordCode] = useState(false);
  // Verified email change (GDPR Art. 16).
  const [emailPhase, setEmailPhase] = useState("form"); // 'form' | 'code'
  const [newEmail, setNewEmail] = useState("");
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const [emailChangeCode, setEmailChangeCode] = useState("");
  const [requestingEmailCode, setRequestingEmailCode] = useState(false);
  const [confirmingEmail, setConfirmingEmail] = useState(false);

  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [doctorClinics, setDoctorClinics] = useState({});
  const [doctorAppointmentTypes, setDoctorAppointmentTypes] = useState({});
  const [expandedDoctors, setExpandedDoctors] = useState({});
  const secretaryDataLoadedRef = useRef(false);
  const secretaryDataFetchingRef = useRef(false);

  useEffect(() => {
    dispatch(fetchSecretaryMe());
  }, [dispatch]);

  useEffect(() => {
    if (!me) return;
    setFullName(me.fullName ?? me.name ?? "");
    setPhone(me.phone ?? "");
  }, [me]);

  useEffect(() => {
    if (secretaryDataLoadedRef.current || secretaryDataFetchingRef.current) return;
    secretaryDataFetchingRef.current = true;
    setDoctorsLoading(true);
    api
      .get("/secretaries/me/doctors")
      .then(({ data }) => {
        const doctors = data?.data?.doctors || data?.doctors || data?.data || data || [];
        const doctorsList = Array.isArray(doctors) ? doctors : [];
        setSecretaryDoctors(doctorsList);
        const fetchDoctorData = async () => {
          const clinicsMap = {};
          const typesMap = {};
          for (const doc of doctorsList) {
            try {
              await new Promise((r) => setTimeout(r, 200));
              const [clinicsResponse, typesResponse] = await Promise.all([
                api.get(`/doctors/${doc._id}/clinics`).catch(() => ({ data: { data: { clinics: [] } } })),
                api.get(`/appointment-types/doctor/${doc._id}`).catch(() => ({ data: { data: { appointmentTypes: [] } } })),
              ]);
              const clinics = clinicsResponse?.data?.data?.clinics || clinicsResponse?.data?.clinics || [];
              const types = typesResponse?.data?.data?.appointmentTypes || typesResponse?.data?.appointmentTypes || typesResponse?.data?.data || typesResponse?.data || [];
              clinicsMap[doc._id] = Array.isArray(clinics) ? clinics : [];
              typesMap[doc._id] = Array.isArray(types) ? types : [];
            } catch {
              clinicsMap[doc._id] = [];
              typesMap[doc._id] = [];
            }
          }
          setDoctorClinics(clinicsMap);
          setDoctorAppointmentTypes(typesMap);
        };
        return fetchDoctorData();
      })
      .then(() => {
        secretaryDataLoadedRef.current = true;
      })
      .catch((err) => {
        showToast(getUserFacingErrorMessage(err, "No se pudieron cargar los médicos asociados."), "error");
        setSecretaryDoctors([]);
      })
      .finally(() => {
        setDoctorsLoading(false);
        secretaryDataFetchingRef.current = false;
      });
  }, []);

  const displayName = me?.fullName ?? me?.name ?? authUser?.fullName ?? authUser?.name ?? "";
  const displayEmail = me?.email ?? authUser?.email ?? "";
  const displayPhone = me?.phone ?? "";
  const avatarInitials = getInitials(displayName || "S");

  // Self-service account deletion (GDPR Art. 17) — password-to-confirm, mirrors
  // the doctor flow. Secretaries hold no clinical data; deletion unlinks them
  // from doctors/clinics and removes the account.
  const deleteAccount = async (password) => {
    if (!password || !password.trim()) {
      setDeleteError("Ingresa tu contraseña para confirmar.");
      return;
    }
    setDeletionLoading(true);
    setDeleteError("");
    try {
      await api.delete("/secretaries/me", {
        data: {
          password,
          reasonCode: deleteReasonCode || undefined,
          reasonText: deleteReasonText.trim() || undefined,
        },
      });
      setConfirmDialog(null);
      setDeletePassword("");
      setDeleteReasonCode("");
      setDeleteReasonText("");
      showToast("Tu cuenta ha sido eliminada.", "success");
      await dispatch(logoutUser());
      navigate("/login", { replace: true });
    } catch (err) {
      setDeleteError(err?.response?.data?.message || "No se pudo eliminar la cuenta.");
      setDeletionLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    setDeletePassword("");
    setDeleteError("");
    setDeleteReasonCode("");
    setDeleteReasonText("");
    setConfirmDialog({
      requiresPassword: true,
      message:
        "¿Estás seguro de eliminar tu cuenta? Esta acción es permanente y no se puede deshacer. Serás desvinculada de los médicos y clínicas asociados. Ingresa tu contraseña para confirmar.",
      onClose: () => {
        setConfirmDialog(null);
        setDeletePassword("");
        setDeleteError("");
        setDeleteReasonCode("");
        setDeleteReasonText("");
      },
    });
  };

  // GDPR Art. 15/20 — download a machine-readable JSON of all my data.
  const [exportingData, setExportingData] = useState(false);
  const handleExportData = async () => {
    setExportingData(true);
    try {
      const res = await api.get("/secretaries/me/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `heidoctor-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showToast("Descarga iniciada.", "success");
    } catch {
      showToast("No se pudieron exportar tus datos.", "error");
    } finally {
      setExportingData(false);
    }
  };

  // Verified email change (GDPR Art. 16) — step 1: code to the NEW address.
  const handleRequestEmailChangeCode = async () => {
    if (!newEmail.trim() || !emailChangePassword) {
      showToast("Ingresa el nuevo correo y tu contraseña.", "error");
      return;
    }
    setRequestingEmailCode(true);
    try {
      await api.post("/auth/secretary/changeEmail/request-code", {
        newEmail: newEmail.trim(),
        password: emailChangePassword,
      });
      setEmailPhase("code");
      showToast("Código enviado a tu nuevo correo.", "success");
    } catch (err) {
      showToast(err?.response?.data?.message || "No se pudo enviar el código.", "error");
    } finally {
      setRequestingEmailCode(false);
    }
  };

  // Step 2: confirm with the code → email switches.
  const handleConfirmEmailChange = async () => {
    if (!emailChangeCode.trim()) {
      showToast("Ingresa el código de confirmación.", "error");
      return;
    }
    setConfirmingEmail(true);
    try {
      await api.patch("/auth/secretary/changeEmail", { code: emailChangeCode.trim() });
      setEmailPhase("form");
      setNewEmail("");
      setEmailChangePassword("");
      setEmailChangeCode("");
      await dispatch(fetchSecretaryMe());
      showToast("Tu correo se actualizó correctamente.", "success");
    } catch (err) {
      showToast(err?.response?.data?.message || "No se pudo confirmar el cambio.", "error");
    } finally {
      setConfirmingEmail(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      showToast(sp.fullNameRequired ?? "El nombre completo es requerido.", "error");
      return;
    }
    if (phone.trim() && phone.replace(/\D/g, "").length < 7) {
      showToast(sp.invalidPhone ?? "El teléfono debe tener al menos 7 dígitos.", "error");
      return;
    }
    try {
      await dispatch(
        updateSecretaryProfile({
          fullName: fullName.trim() || undefined,
          phone: phone.trim() || undefined,
        })
      ).unwrap();
      showToast(sp.profileUpdated ?? "Perfil actualizado.", "success");
      setEditingProfile(false);
    } catch (err) {
      const msg = typeof err === "string" ? err : getUserFacingErrorMessage(err, sp.updateError ?? "Error al actualizar.");
      showToast(msg, "error");
    }
  };

  const handleRequestPasswordChangeCode = async () => {
    if (!currentPassword || !newPassword) {
      showToast("Revisa los campos de contraseña.", "error");
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      showToast(strength.message, "error");
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      showToast("Las contraseñas no coinciden.", "error");
      return;
    }
    setRequestingPasswordCode(true);
    try {
      await dispatch(requestPasswordChangeCode({ passwordCurrent: currentPassword })).unwrap();
      setPasswordChangePhase("code");
      showToast("Código de confirmación enviado a tu correo.", "success");
    } catch (err) {
      const msg = typeof err === "string" ? err : err?.message;
      showToast(msg || "No se pudo enviar el código.", "error");
    } finally {
      setRequestingPasswordCode(false);
    }
  };

  const handleConfirmPasswordChange = async () => {
    if (!passwordChangeCode) {
      showToast("Ingresa el código que recibiste por correo.", "error");
      return;
    }
    setChangingPassword(true);
    try {
      await dispatch(
        changePassword({
          code: passwordChangeCode,
          password: newPassword,
          passwordConfirm: newPasswordConfirm,
        })
      ).unwrap();
      setCurrentPassword("");
      setNewPassword("");
      setNewPasswordConfirm("");
      setPasswordChangeCode("");
      setPasswordChangePhase("form");
      showToast("Contraseña actualizada correctamente.", "success");
    } catch (err) {
      const msg = typeof err === "string" ? err : err?.message;
      showToast(msg || "No se pudo cambiar la contraseña.", "error");
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading && !me) {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center overflow-y-auto px-2 pt-0 sm:px-4 scrollbar-hide">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-gray-200 border-t-[#70C1E3]" aria-hidden />
          <p className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
            {p.loadingProfile ?? "Cargando perfil..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
      <div className="sticky top-0 z-10 mb-6 w-full rounded-2xl bg-white/90 p-4 shadow-sm sm:p-6">
        <h1 className="text-xl font-bold sm:text-2xl" style={{ color: "#1C1C1E" }}>
          {sp.title ?? "Mi Perfil"}
        </h1>
      </div>

      {/* Profile picture + info card (same layout as doctor: photo left, info right) */}
      <div className="mb-6 flex flex-col gap-4 rounded-2xl bg-white/90 p-4 shadow-sm sm:flex-row sm:items-start sm:p-6">
        <input
          ref={profilePhotoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setUploadingPhoto(true);
            try {
              await dispatch(uploadSecretaryProfilePhoto(file)).unwrap();
              showToast(sp.photoUpdated ?? "Foto actualizada.", "success");
            } catch (err) {
              showToast(err ?? (sp.photoError ?? "No se pudo subir la foto."), "error");
            } finally {
              setUploadingPhoto(false);
            }
          }}
        />
        <button
          type="button"
          onClick={() => profilePhotoInputRef.current?.click()}
          disabled={uploadingPhoto}
          className="relative flex h-24 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-2xl font-bold focus:outline-none focus:ring-2 focus:ring-[#70C1E3] focus:ring-offset-2 disabled:opacity-70"
          style={{
            backgroundColor: "rgba(112, 193, 227, 0.3)",
            color: "#1C1C1E",
            border: "2px solid rgba(112, 193, 227, 0.4)",
            boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.5)",
          }}
          aria-label={sp.uploadPhoto ?? "Subir foto"}
        >
          {(() => {
            const src = getProfileImageUrl(me?.profileImageUrl ?? me?.profile?.profileImageUrl ?? authUser?.profileImageUrl ?? authUser?.profile?.profileImageUrl ?? authUser?.profile?.photo);
            return (
              <AuthedAvatar
                src={src}
                alt=""
                className="h-full w-full object-cover"
                fallback={<span>{avatarInitials}</span>}
              />
            );
          })()}
          {uploadingPhoto && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
            </span>
          )}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-start sm:justify-between" style={{ borderColor: "#E5E7EB" }}>
          <div className="min-w-0 space-y-3 text-sm">
            <div>
              <p className="text-base font-semibold" style={{ color: "#1C1C1E" }}>
                {displayName || (sp.notSpecified ?? "—")}
              </p>
              {displayEmail && (
                <p className="truncate" style={{ color: "#555" }}>
                  {displayEmail}
                </p>
              )}
              {displayPhone && (
                <p style={{ color: "#555" }}>
                  {displayPhone}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingProfile(true)}
            disabled={saving}
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border transition-colors hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#70C1E3] focus:ring-offset-2 disabled:opacity-60"
            style={{ borderColor: "#E5E7EB", color: "#374151" }}
            aria-label={sp.edit ?? "Editar"}
          >
            <Pencil className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Edit profile modal */}
      {editingProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8"
          onClick={() => setEditingProfile(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-white px-8 py-12 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
                {sp.editProfile ?? "Editar perfil"}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="rounded-lg p-2 hover:bg-gray-100 transition-colors"
                style={{ color: "#555" }}
                aria-label={c.close ?? "Cerrar"}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>
                  {sp.fullName ?? "Nombre completo"}
                </label>
                <Input
                  placeholder={sp.fullNamePlaceholder ?? "Nombre completo"}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-2"
                />
              </div>
              <div>
                <label className="text-sm font-semibold" style={{ color: "#1C1C1E" }}>
                  {sp.phone ?? "Teléfono"}
                </label>
                <Input
                  placeholder={sp.phonePlaceholder ?? "Teléfono"}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-2"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingProfile(false)}>
                {c.cancel ?? "Cancelar"}
              </Button>
              <Button type="button" onClick={handleSaveProfile} disabled={saving}>
                {saving ? (sp.saving ?? "Guardando...") : (c.save ?? "Guardar")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Linked doctors section */}
      <div className="mb-6 rounded-2xl bg-white/90 p-4 shadow-sm sm:p-6 w-full">
        <h2 className="mb-4 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          {sp.linkedDoctors ?? "Doctores Asociados"}
        </h2>
        {doctorsLoading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-sm" style={{ color: "#555" }}>
              {sp.loading ?? "Cargando información..."}
            </p>
          </div>
        ) : secretaryDoctors.length === 0 ? (
          <div className="rounded-xl bg-gray-50 p-6">
            <p className="text-center text-sm" style={{ color: "#555" }}>
              {sp.noDoctors ?? "No tienes doctores asociados. Los doctores pueden vincularte desde su perfil."}
            </p>
          </div>
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {secretaryDoctors.map((doctor) => {
              const doctorId = doctor._id;
              const clinics = doctorClinics[doctorId] || [];
              const appointmentTypes = doctorAppointmentTypes[doctorId] || [];
              const isExpanded = expandedDoctors[doctorId] || false;
              const doctorName = doctor.fullName || doctor.name || "Doctor";
              const initials = getInitials(doctorName);
              return (
                <div
                  key={doctorId}
                  className="rounded-xl border bg-gray-50 p-4 sm:p-6"
                  style={{ borderColor: "#E5E7EB" }}
                >
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full font-bold text-white sm:h-12 sm:w-12"
                        style={{ backgroundColor: "#6366F1" }}
                      >
                        <span className="text-xs sm:text-sm">{initials}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-base font-semibold sm:text-lg" style={{ color: "#1C1C1E" }}>
                          {doctorName}
                        </h3>
                        {doctor.email && (
                          <p className="truncate text-xs sm:text-sm" style={{ color: "#555" }}>
                            {doctor.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedDoctors({ ...expandedDoctors, [doctorId]: !isExpanded })}
                      className="self-start rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:self-auto sm:text-sm"
                      style={{
                        backgroundColor: isExpanded ? "#70C1E3" : "rgba(112, 193, 227, 0.1)",
                        color: "#1C1C1E",
                      }}
                    >
                      {isExpanded ? (sp.hide ?? "Ocultar") : (sp.viewDetails ?? "Ver detalles")}
                    </button>
                  </div>
                  {isExpanded && (
                    <div className="mt-4 space-y-4 border-t pt-4" style={{ borderColor: "#E5E7EB" }}>
                      <div>
                        <h3 className="mb-2 text-sm font-semibold" style={{ color: "#1C1C1E" }}>
                          {sp.clinics ?? "Clínicas"} ({clinics.length})
                        </h3>
                        {clinics.length === 0 ? (
                          <p className="text-xs" style={{ color: "#555" }}>
                            {sp.noClinics ?? "Este doctor no tiene clínicas asociadas."}
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                            {clinics.map((clinic) => (
                              <div
                                key={clinic._id}
                                className="rounded-lg border px-3 py-2"
                                style={{ borderColor: "#E5E7EB" }}
                              >
                                <div className="text-xs font-medium sm:text-sm" style={{ color: "#1C1C1E" }}>
                                  {clinic.name || clinic._id}
                                </div>
                                {(clinic.locationReference || clinic.googleMapsLink) && (
                                  <div className="mt-1 break-words text-xs" style={{ color: "#555" }}>
                                    {clinic.locationReference && <span>{clinic.locationReference}</span>}
                                    {clinic.googleMapsLink && (
                                      <a href={clinic.googleMapsLink} target="_blank" rel="noopener noreferrer" className="ml-1 text-[#70C1E3] hover:underline">
                                        Ver ubicación
                                      </a>
                                    )}
                                  </div>
                                )}
                                {clinic.phone && (
                                  <div className="mt-1 text-xs" style={{ color: "#555" }}>
                                    {clinic.phone}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <h3 className="mb-2 text-sm font-semibold" style={{ color: "#1C1C1E" }}>
                          {sp.appointmentTypes ?? "Tipos de Cita"} ({appointmentTypes.length})
                        </h3>
                        {appointmentTypes.length === 0 ? (
                          <p className="text-xs" style={{ color: "#555" }}>
                            {sp.noAppointmentTypes ?? "Este doctor no tiene tipos de cita configurados."}
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                            {appointmentTypes.map((type) => (
                              <div
                                key={type._id}
                                className="flex items-center gap-2 rounded-lg border px-3 py-2"
                                style={{ borderColor: "#E5E7EB" }}
                              >
                                <div
                                  className="h-3 w-3 flex-shrink-0 rounded-full"
                                  style={{ backgroundColor: type.color || "#6366F1" }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium" style={{ color: "#1C1C1E" }}>
                                    {type.name}
                                  </div>
                                  {type.defaultDurationMinutes && (
                                    <div className="text-xs" style={{ color: "#555" }}>
                                      {type.defaultDurationMinutes} minutos
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Correo electrónico — cambio verificado (RGPD Art. 16) */}
      <div className="mb-6 rounded-2xl bg-white/90 p-4 shadow-sm sm:p-6 w-full">
        <h2 className="mb-1 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          Correo electrónico
        </h2>
        <p className="mb-4 text-sm" style={{ color: "#555" }}>
          Correo actual: <strong>{displayEmail || "—"}</strong>. Para cambiarlo, enviaremos un
          código de confirmación a la nueva dirección.
        </p>
        {emailPhase === "form" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
              <Input
                type="email"
                placeholder="Nuevo correo electrónico"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
              <Input
                type="password"
                placeholder="Tu contraseña actual"
                value={emailChangePassword}
                onChange={(e) => setEmailChangePassword(e.target.value)}
              />
            </div>
            <Button
              type="button"
              onClick={handleRequestEmailChangeCode}
              disabled={requestingEmailCode || !newEmail.trim() || !emailChangePassword}
              variant="secondary"
              className="mt-4"
            >
              {requestingEmailCode ? "Enviando código..." : "Enviar código de confirmación"}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm mb-3" style={{ color: "#555" }}>
              Ingresa el código que enviamos a <strong>{newEmail}</strong>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
              <Input
                placeholder="Código de confirmación"
                value={emailChangeCode}
                onChange={(e) => setEmailChangeCode(e.target.value)}
              />
            </div>
            <div className="mt-4 flex gap-3">
              <Button
                type="button"
                onClick={handleConfirmEmailChange}
                disabled={confirmingEmail || !emailChangeCode.trim()}
                variant="secondary"
              >
                {confirmingEmail ? "Confirmando..." : "Confirmar cambio"}
              </Button>
              <Button
                type="button"
                onClick={() => { setEmailPhase("form"); setEmailChangeCode(""); }}
                variant="ghost"
              >
                Cancelar
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Security / change password */}
      <div className="mb-6 rounded-2xl bg-white/90 p-4 shadow-sm sm:p-6 w-full">
        <h2 className="mb-4 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          Seguridad
        </h2>
        {passwordChangePhase === "form" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
              <Input
                type="password"
                placeholder="Contraseña actual"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <Input
                type="password"
                placeholder="Nueva contraseña"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Input
                type="password"
                placeholder="Confirmar nueva contraseña"
                value={newPasswordConfirm}
                onChange={(e) => setNewPasswordConfirm(e.target.value)}
              />
            </div>
            <Button
              type="button"
              onClick={handleRequestPasswordChangeCode}
              disabled={
                requestingPasswordCode ||
                !currentPassword ||
                !newPassword ||
                !newPasswordConfirm
              }
              variant="secondary"
              className="mt-4"
            >
              {requestingPasswordCode ? "Enviando código..." : "Enviar código de confirmación"}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm mb-3" style={{ color: "#555" }}>
              Ingresa el código de confirmación que enviamos a tu correo.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
              <Input
                placeholder="Código de confirmación"
                value={passwordChangeCode}
                onChange={(e) => setPasswordChangeCode(e.target.value)}
              />
            </div>
            <div className="mt-4 flex gap-3">
              <Button
                type="button"
                onClick={handleConfirmPasswordChange}
                disabled={changingPassword || !passwordChangeCode}
                variant="secondary"
              >
                {changingPassword ? "Guardando..." : "Confirmar cambio"}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setPasswordChangePhase("form");
                  setPasswordChangeCode("");
                }}
                variant="ghost"
              >
                Cancelar
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Mis datos — descarga RGPD Art. 15/20 */}
      <div className="mb-6 rounded-2xl bg-white/90 p-4 shadow-sm sm:p-6 w-full">
        <h2 className="mb-1 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          Mis datos
        </h2>
        <p className="mb-4 text-sm" style={{ color: "#555" }}>
          Descarga una copia de todos tus datos (perfil, médicos y clínicas
          vinculados, solicitudes) en formato JSON legible por máquina.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={handleExportData}
          disabled={exportingData}
        >
          {exportingData ? "Preparando..." : "Descargar mis datos"}
        </Button>
      </div>

      {/* Zona de peligro — self-service account deletion (RGPD Art. 17) */}
      <div
        className="mb-6 rounded-2xl bg-white/90 p-4 shadow-sm sm:p-6 w-full"
        style={{ borderColor: "#FECACA", borderWidth: 1, borderStyle: "solid" }}
      >
        <h2 className="mb-1 text-lg font-semibold" style={{ color: "#B91C1C" }}>
          Eliminar cuenta
        </h2>
        <p className="mb-4 text-sm" style={{ color: "#555" }}>
          La eliminación de tu cuenta es permanente e inmediata. Serás desvinculada
          de los médicos y clínicas asociados y no se puede deshacer.
        </p>
        <button
          type="button"
          disabled={deletionLoading}
          onClick={handleDeleteAccount}
          className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: "#DC2626" }}
        >
          {deletionLoading ? "Eliminando..." : "Eliminar mi cuenta"}
        </button>
      </div>

      <Toast toast={toast} onClose={hideToast} />
      {confirmDialog && (
        <ConfirmDialog
          open={!!confirmDialog}
          onClose={confirmDialog.onClose || (() => setConfirmDialog(null))}
          onConfirm={
            confirmDialog.requiresPassword
              ? () => deleteAccount(deletePassword)
              : () => {
                  if (confirmDialog.onConfirm) confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }
          }
          message={confirmDialog.message}
          confirmText={
            confirmDialog.requiresPassword
              ? deletionLoading
                ? "Eliminando…"
                : "Eliminar"
              : "Confirmar"
          }
          cancelText="Cancelar"
          confirmColor={confirmDialog.requiresPassword ? "#DC2626" : undefined}
        >
          {confirmDialog.requiresPassword ? (
            <div className="mt-2 space-y-3">
              <div>
                <label className="block text-sm mb-1" style={{ color: "#555" }}>
                  Motivo (opcional)
                </label>
                <select
                  value={deleteReasonCode}
                  onChange={(e) => setDeleteReasonCode(e.target.value)}
                  className="w-full rounded-lg px-3 py-2"
                  style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }}
                >
                  <option value="">Prefiero no decirlo</option>
                  {DELETION_REASONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.es}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                value={deleteReasonText}
                onChange={(e) => setDeleteReasonText(e.target.value)}
                placeholder="Comentarios adicionales (opcional)"
                rows={2}
                maxLength={1000}
                className="w-full rounded-lg px-3 py-2 text-sm"
                style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }}
              />
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => {
                  setDeletePassword(e.target.value);
                  if (deleteError) setDeleteError("");
                }}
                placeholder="Contraseña"
                className="w-full rounded-lg px-3 py-2"
                style={{ color: "#1C1C1E", border: "1px solid #CCCCCC" }}
              />
              {deleteError ? (
                <p className="mt-1 text-sm" style={{ color: "#B91C1C" }}>
                  {deleteError}
                </p>
              ) : null}
            </div>
          ) : null}
        </ConfirmDialog>
      )}
    </div>
  );
}
