// src/redux/slices/authSlice.js
import {
  createSlice,
  createAsyncThunk,
  isRejectedWithValue,
} from "@reduxjs/toolkit";
import axios from "axios";
import axiosInstance from "../../utils/axiosInstance";
import { setToken, getToken, removeToken, setUserType, getUserType, removeUserType, getRefreshToken, removeRefreshToken } from "../../utils/tokenStorage";
import { BASE_URL, VERSION_URL } from "../../../config";
import { resetAppointments } from "./appointmentsSlice";
import { resetDoctorState } from "./doctorSlice";
import { syncPreferredLanguage } from "./languageSlice";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

const USER_URL = `${BASE_URL}${VERSION_URL}/users`;

/* ----------------- helpers ----------------- */
const normErr = (err, fallback = "Ocurrió un error. Por favor, intenta nuevamente.") => ({
  message: getUserFacingErrorMessage(err, fallback),
  status: err?.response?.status || 0,
});

/* ----------------- thunks ------------------ */

// Login - use explicit type if provided; otherwise default to doctor
export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async ({ email, password, userType = null }, { rejectWithValue, dispatch }) => {
    try {
      // If userType is provided, use type-specific endpoint
      // Otherwise, use stored type or default to doctor
      let type = userType || getUserType() || "doctor";
      const loginEndpoint = `/auth/${type}/login`;

      const { data } = await axiosInstance.post(loginEndpoint, {
        email,
        password,
      });

      const token = data?.token;
      const responseType = data?.data?.type || data?.type;
      type = responseType || type;

      if (token) {
        setToken(token);
        if (type) {
          setUserType(type);
        }
      }

      // Fetch profile using the correct type-specific endpoint
      const me = await dispatch(fetchMe(type)).unwrap();

      // Push the app's current language choice to the account so notifications
      // and emails follow it (best-effort — never blocks login).
      try {
        const lang =
          (typeof window !== "undefined" && localStorage.getItem("language")) || "es";
        dispatch(syncPreferredLanguage(lang));
      } catch (_) { /* non-fatal */ }

      return { token, user: me, userType: type };
    } catch (err) {
      // Handle network errors specifically
      if (err?.code === 'ERR_NETWORK' || err?.message === 'Network Error') {
        const errorMessage = `No se pudo conectar al servidor. Por favor, verifica que el backend esté ejecutándose en ${BASE_URL}`;
        return rejectWithValue(errorMessage);
      }

      // Handle 403 -- blocked, email not verified, pending approval, or rejected.
      const httpStatus = err?.response?.status;
      if (httpStatus === 403) {
        const serverMsg = err?.response?.data?.message || "";
        // Prefer the backend's stable machine code; fall back to message
        // matching only for older backends that don't send one.
        const serverCode = err?.response?.data?.code;
        if (serverCode) {
          return rejectWithValue({ code: serverCode, message: serverMsg });
        }
        if (/blocked|bloquea/i.test(serverMsg)) {
          return rejectWithValue({ code: "ACCOUNT_BLOCKED", message: serverMsg });
        }
        if (/verif(y|ica|ies|ication)/i.test(serverMsg)) {
          return rejectWithValue({ code: "EMAIL_NOT_VERIFIED", message: serverMsg });
        }
        if (/rejected|rechazad/i.test(serverMsg)) {
          return rejectWithValue({ code: "ACCOUNT_REJECTED", message: serverMsg });
        }
        return rejectWithValue({ code: "ACCOUNT_PENDING", message: serverMsg });
      }

      const error = normErr(err, "Error al iniciar sesión. Por favor, verifica tus credenciales.");
      const msg = (typeof error === "object" && error?.message) ? error.message : String(error);
      const status = typeof error === "object" ? error?.status : undefined;
      // Treat 404 or explicit "not found" / "no user" / "no account" as email-not-found
      const isEmailNotFound =
        status === 404 ||
        /not found|no (user|account|existe|encontrado)|invalid email|email (not found|doesn't exist|no existe)/i.test(msg) ||
        /no existe.*cuenta|cuenta.*no existe/i.test(msg);
      if (isEmailNotFound) {
        return rejectWithValue({ code: "EMAIL_NOT_FOUND" });
      }
      return rejectWithValue(msg);
    }
  }
);

export const signupUser = createAsyncThunk(
  "auth/signupUser",
  async (payload, { rejectWithValue, dispatch }) => {
    try {
      // You keep your current patient signup shape
      const body = {
        ...payload,
        role: "patient",
        profile: {
          address: {
            street: payload.street,
            city: payload.city,
            country: "ecuador",
          },
        },
      };
      const { data } = await axios.post(`${USER_URL}/signup`, body);
      const token = data?.token;
      if (token) setToken(token);

      const me = await dispatch(fetchMe()).unwrap();
      return { token, user: me };
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo completar el registro."));
    }
  }
);

// Doctor signup using new endpoint: /api/auth/doctor/register
export const signupDoctor = createAsyncThunk(
  "auth/signupDoctor",
  async (payload, { rejectWithValue, dispatch }) => {
    try {
      const body = {
        type: "doctor",
        userType: "doctor",
        fullName: payload.fullName,
        email: payload.email,
        password: payload.password,
        passwordConfirm: payload.passwordConfirm,
        acceptedTerms: payload.acceptedTerms,
        acceptedPrivacy: payload.acceptedPrivacy,
      };
      const url = `${BASE_URL}${VERSION_URL}/auth/doctor/register`;
      const { data } = await axios.post(url, body, {
        headers: { "Content-Type": "application/json" },
        params: { type: "doctor" },
      });
      // TODO: When email verification is enabled, the response may include
      // a flag indicating whether the user needs to verify their email.
      return { message: data?.message || "Registro exitoso." };
    } catch (err) {
      const error = normErr(err, "No se pudo completar el registro del médico.");
      return rejectWithValue(error.message || error);
    }
  }
);

// Secretary signup using new endpoint: /api/auth/secretary/register
export const signupSecretary = createAsyncThunk(
  "auth/signupSecretary",
  async (payload, { rejectWithValue, dispatch }) => {
    try {
      const body = {
        type: "secretary",
        userType: "secretary",
        fullName: payload.fullName,
        email: payload.email,
        password: payload.password,
        passwordConfirm: payload.passwordConfirm,
        phone: payload.phone,
        acceptedTerms: payload.acceptedTerms,
        acceptedPrivacy: payload.acceptedPrivacy,
      };
      const url = `${BASE_URL}${VERSION_URL}/auth/secretary/register`;
      const { data } = await axios.post(url, body, {
        headers: { "Content-Type": "application/json" },
        params: { type: "secretary" },
      });
      // No token yet: the account isn't usable until the email is verified.
      return { message: data?.message || "Registro exitoso." };
    } catch (err) {
      const error = normErr(err, "No se pudo completar el registro de la secretaria.");
      return rejectWithValue(error.message || error);
    }
  }
);

// Verify a sign-up email code (S1). userType must be passed explicitly — the
// caller isn't logged in yet. Patient/secretary get a token back (first real
// login); doctor doesn't, since the separate admin-approval gate still applies.
export const verifyEmail = createAsyncThunk(
  "auth/verifyEmail",
  async ({ email, code, userType = "doctor" }, { rejectWithValue, dispatch }) => {
    try {
      const { data } = await axiosInstance.post(`/auth/${userType}/verify-email`, {
        email,
        code,
      });
      const token = data?.token;
      if (token) {
        setToken(token);
        setUserType(userType);
        const me = await dispatch(fetchMe(userType)).unwrap();
        return { token, user: me, userType, message: data?.message };
      }
      return { message: data?.message, userType };
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo verificar el código."));
    }
  }
);

export const resendVerification = createAsyncThunk(
  "auth/resendVerification",
  async ({ email, userType = "doctor" }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.post(`/auth/${userType}/resend-verification`, {
        email,
      });
      return data?.message || "Código reenviado.";
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo reenviar el código."));
    }
  }
);

// S2 step 1: confirm the current password, get a confirmation code emailed
export const requestPasswordChangeCode = createAsyncThunk(
  "auth/requestPasswordChangeCode",
  async ({ passwordCurrent }, { rejectWithValue }) => {
    try {
      const userType = getUserType() || "doctor";
      const { data } = await axiosInstance.post(
        `/auth/${userType}/updatePassword/request-code`,
        { passwordCurrent },
      );
      return data?.message || "Código enviado.";
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo enviar el código."));
    }
  }
);

// Fetch self (used after login/signup and on app boot)
// userType can be: "doctor", "secretary", "patient", or null (will try to get from localStorage)
export const fetchMe = createAsyncThunk(
  "auth/fetchMe",
  async (userType = null, { rejectWithValue }) => {
    try {
      // Get user type from parameter, localStorage, or try to determine from token
      const type = userType || getUserType();

      if (!type) {
        console.error("[authSlice] fetchMe failed: User type not found");
        throw new Error("No se encontró el tipo de usuario. Por favor, inicia sesión nuevamente.");
      }

      let endpoint;
      let userKey;
      
      switch (type) {
        case "doctor":
          endpoint = "/doctors/me";
          userKey = "doctor";
          break;
        case "secretary":
          endpoint = "/secretaries/me";
          userKey = "secretary";
          break;
        case "patient":
          endpoint = "/patients/me";
          userKey = "patient";
          break;
        default:
          console.error("[authSlice] fetchMe failed: Unknown user type", type);
          throw new Error(`Tipo de usuario desconocido: ${type}`);
      }

      const { data } = await axiosInstance.get(endpoint);

      // Handle different response structures
      const user = data?.data?.[userKey] || data?.data?.user || data?.[userKey] || data?.user || data;


      return user;
    } catch (err) {
      console.error("[authSlice] fetchMe failed:", {
        error: err,
        userType,
        timestamp: new Date().toISOString()
      });
      const error = normErr(err, "No se pudo cargar el perfil.");
      return rejectWithValue(error.message || error);
    }
  }
);

// S2 step 2: confirm the code emailed by requestPasswordChangeCode, set the
// new password (rotates token on server), then refresh user.
export const changePassword = createAsyncThunk(
  "auth/changePassword",
  async (
    { code, password, passwordConfirm },
    { rejectWithValue, dispatch }
  ) => {
    try {
      const userType = getUserType() || "doctor";
      const { data } = await axiosInstance.patch(
        `/auth/${userType}/updatePassword`,
        {
          code,
          password,
          passwordConfirm,
        }
      );
      const token = data?.token;
      if (token) setToken(token);
      const me = await dispatch(fetchMe()).unwrap();
      return { token, user: me };
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo cambiar la contraseña."));
    }
  }
);

// userType must be passed explicitly here (unlike changePassword) since the
// caller isn't logged in yet — there's no stored token/userType to fall back on.
export const requestPasswordReset = createAsyncThunk(
  "auth/requestPasswordReset",
  async ({ email, userType = "doctor" }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.post(
        `/auth/${userType}/forgotPassword`,
        { email },
      );
      return data?.message || "Código de restablecimiento enviado.";
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo enviar el código de restablecimiento."));
    }
  }
);

export const resetPassword = createAsyncThunk(
  "auth/resetPassword",
  async (
    { resetCode, password, passwordConfirm, userType = "doctor" },
    { rejectWithValue }
  ) => {
    try {
      const { data } = await axiosInstance.patch(
        `/auth/${userType}/resetPassword/${resetCode}`,
        {
          password,
          passwordConfirm,
        }
      );
      return data?.message || "La contraseña se ha restablecido.";
    } catch (err) {
      return rejectWithValue(normErr(err, "No se pudo restablecer la contraseña."));
    }
  }
);

export const logoutUser = createAsyncThunk("auth/logoutUser", async (_, { getState, dispatch }) => {
  // CURRENT MODE: server sessionless; best-effort logout endpoint is optional.
  const userType = getUserType();

  // Revoke the refresh token server-side so the session is truly dead (this is
  // the whole point of the short-token scheme). Best-effort.
  try {
    await axiosInstance.post("/auth/logout", { refreshToken: getRefreshToken() });
  } catch (_) {}
  if (userType) {
    try {
      await axiosInstance.get(`/auth/${userType}/logout`);
    } catch (_) {}
  }

  removeToken();
  removeRefreshToken();
  removeUserType();
  dispatch(resetAppointments());
  dispatch(resetDoctorState());
  if (typeof axiosInstance.clearCache === "function") {
    axiosInstance.clearCache("");
  }
  return true;
});

// Rehydrate on app load (if a token is present, try to fetch me)
export const initAuth = createAsyncThunk(
  "auth/initAuth",
  async (_, { dispatch }) => {
    const token = getToken();
    if (!token) return { token: null, user: null };
    
    const userType = getUserType();
    if (!userType) {
      removeToken();
      return { token: null, user: null };
    }
    
    try {
      const me = await dispatch(fetchMe(userType)).unwrap();
      return { token, user: me, userType };
    } catch (_) {
      removeToken();
      removeUserType();
      return { token: null, user: null, userType: null };
    }
  }
);

/* ----------------- slice ------------------ */

const initialState = {
  token: getToken() || null,
  user: null,
  userType: getUserType() || null, // Initialize from localStorage
  loading: {
    login: false,
    signup: false,
    signupDoctor: false,
    signupSecretary: false,
    changePassword: false,
    requestPasswordChangeCode: false,
    requestPasswordReset: false,
    resetPassword: false,
    verifyEmail: false,
    resendVerification: false,
    fetchMe: false,
    logout: false,
  },
  error: {
    login: null,
    signup: null,
    signupDoctor: null,
    signupSecretary: null,
    changePassword: null,
    requestPasswordChangeCode: null,
    requestPasswordReset: null,
    resetPassword: null,
    verifyEmail: null,
    resendVerification: null,
    fetchMe: null,
  },
  authBanner: { type: null, message: null },
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearLoginError: (s) => {
      s.error.login = null;
    },
    clearSignupError: (s) => {
      s.error.signup = null;
    },
    clearSignupDoctorError: (s) => {
      s.error.signupDoctor = null;
    },
    clearSignupSecretaryError: (s) => {
      s.error.signupSecretary = null;
    },
    clearChangePasswordError: (s) => {
      s.error.changePassword = null;
      s.error.requestPasswordChangeCode = null;
    },
    clearVerifyEmailError: (s) => {
      s.error.verifyEmail = null;
      s.error.resendVerification = null;
    },
    clearAllErrors: (s) => {
      s.error = {
        login: null,
        signup: null,
        signupDoctor: null,
        signupSecretary: null,
        changePassword: null,
        requestPasswordChangeCode: null,
        requestPasswordReset: null,
        resetPassword: null,
        verifyEmail: null,
        resendVerification: null,
        fetchMe: null,
      };
    },
    clearAuth: (s) => {
      removeToken();
      removeUserType();
      Object.assign(s, initialState, { token: null, user: null });
    },
    clearAuthBanner: (s) => {
      s.authBanner = { type: null, message: null };
    },
  },
  extraReducers: (b) => {
    const start = (k) => (s) => {
      s.loading[k] = true;
      s.error[k] = null;
    };
    const fail = (k) => (s, a) => {
      s.loading[k] = false;
      if (typeof a.payload === "object" && a.payload?.code) {
        s.error[k] = a.payload;
      } else {
        const errorMsg = typeof a.payload === 'string'
          ? a.payload
          : a.payload?.message || a.payload || "Ocurrió un error. Por favor, intenta nuevamente.";
        s.error[k] = errorMsg;
      }
    };
    const okAuth = (k) => (s, a) => {
      s.loading[k] = false;
      s.token = a.payload.token || s.token;
      s.user = a.payload.user ?? s.user;
      // Store userType if provided (both in Redux state and localStorage)
      if (a.payload.userType) {
        s.userType = a.payload.userType;
        setUserType(a.payload.userType);
      }
    };

    b
      // login
      .addCase(loginUser.pending, start("login"))
      .addCase(loginUser.fulfilled, okAuth("login"))
      .addCase(loginUser.rejected, fail("login"))

      // signup
      .addCase(signupUser.pending, start("signup"))
      .addCase(signupUser.fulfilled, okAuth("signup"))
      .addCase(signupUser.rejected, fail("signup"))

      // signup doctor (no token/user stored -- admin approval required)
      .addCase(signupDoctor.pending, start("signupDoctor"))
      .addCase(signupDoctor.fulfilled, (s) => {
        s.loading.signupDoctor = false;
        s.error.signupDoctor = null;
      })
      .addCase(signupDoctor.rejected, fail("signupDoctor"))

      // signup secretary (no token/user stored -- must verify email first)
      .addCase(signupSecretary.pending, start("signupSecretary"))
      .addCase(signupSecretary.fulfilled, (s) => {
        s.loading.signupSecretary = false;
        s.error.signupSecretary = null;
      })
      .addCase(signupSecretary.rejected, fail("signupSecretary"))

      // verify email (S1)
      .addCase(verifyEmail.pending, start("verifyEmail"))
      .addCase(verifyEmail.fulfilled, (s, a) => {
        s.loading.verifyEmail = false;
        if (a.payload.token) okAuth("verifyEmail")(s, a);
      })
      .addCase(verifyEmail.rejected, fail("verifyEmail"))

      // resend verification code (S1)
      .addCase(resendVerification.pending, start("resendVerification"))
      .addCase(resendVerification.fulfilled, (s) => {
        s.loading.resendVerification = false;
      })
      .addCase(resendVerification.rejected, fail("resendVerification"))

      // request password-change code (S2 step 1)
      .addCase(requestPasswordChangeCode.pending, start("requestPasswordChangeCode"))
      .addCase(requestPasswordChangeCode.fulfilled, (s) => {
        s.loading.requestPasswordChangeCode = false;
      })
      .addCase(requestPasswordChangeCode.rejected, fail("requestPasswordChangeCode"))

      // change password (S2 step 2)
      .addCase(changePassword.pending, start("changePassword"))
      .addCase(changePassword.fulfilled, (s, a) => {
        okAuth("changePassword")(s, a);
        s.authBanner = {
          type: "success",
          message: "La contraseña se cambió correctamente.",
        };
      })
      .addCase(changePassword.rejected, (s, a) => {
        fail("changePassword")(s, a);
        s.authBanner = {
          type: "error",
          message: a.payload?.message || "No se pudo cambiar la contraseña.",
        };
      })

      // fetch me
      .addCase(fetchMe.pending, start("fetchMe"))
      .addCase(fetchMe.fulfilled, (s, a) => {
        s.loading.fetchMe = false;
        s.user = a.payload;
        // Update userType from user object or localStorage if not already set
        const userTypeFromUser = a.payload?.type || a.payload?.role;
        if (userTypeFromUser && !s.userType) {
          s.userType = userTypeFromUser;
          setUserType(userTypeFromUser);
        } else if (!s.userType) {
          // Fallback to localStorage
          const storedType = getUserType();
          if (storedType) {
            s.userType = storedType;
          }
        }
      })
      .addCase(fetchMe.rejected, fail("fetchMe"))

      // logout
      .addCase(logoutUser.pending, (s) => {
        s.loading.logout = true;
      })
      .addCase(logoutUser.fulfilled, (s) => {
        Object.assign(s, initialState, { token: null, user: null, userType: null });
      })
      .addCase(logoutUser.rejected, (s) => {
        s.loading.logout = false;
      })

      // request/reset password
      .addCase(requestPasswordReset.pending, start("requestPasswordReset"))
      .addCase(requestPasswordReset.fulfilled, (s) => {
        s.loading.requestPasswordReset = false;
      })
      .addCase(requestPasswordReset.rejected, fail("requestPasswordReset"))

      .addCase(resetPassword.pending, start("resetPassword"))
      .addCase(resetPassword.fulfilled, (s) => {
        s.loading.resetPassword = false;
      })
      .addCase(resetPassword.rejected, fail("resetPassword"));

    // If any thunk rejects with 401, clear auth (e.g., fetchMe expired)
    b.addMatcher(
      (action) => isRejectedWithValue(action) && action.payload?.status === 401,
      (state) => {
        removeToken();
        removeUserType();
        Object.assign(state, initialState, { token: null, user: null });
      }
    );
  },
});

export const {
  clearLoginError,
  clearSignupError,
  clearSignupDoctorError,
  clearSignupSecretaryError,
  clearChangePasswordError,
  clearVerifyEmailError,
  clearAllErrors,
  clearAuth,
  clearAuthBanner,
} = authSlice.actions;

export default authSlice.reducer;

/* ----------------------------------------------------------------
[SAFE-UPGRADE NOTES] (Option B: cookie-based refresh)

CLIENT:
- In login/signup thunks, call the endpoints with { withCredentials: true }
  ONLY IF your backend sets an HttpOnly refresh cookie there.
- Do NOT store refresh token in localStorage; keep only short-lived access token.
- In axiosInstance: enable withCredentials and add a 401 -> /auth/refresh flow.
- Access token can still live in localStorage or in memory; in-memory is safer.

SERVER:
- CORS:
    origin: EXACT allowed origins (e.g., http://localhost:5173, https://yourdomain.com)
    credentials: true
- Set refresh cookie on login/signup:
    res.cookie('refreshToken', token, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict', path: '/api/v1/auth/refresh',
      maxAge: 1000*60*60*24*7
    });
- Implement:
    POST /auth/refresh -> reads refresh cookie, issues new short-lived access token (JSON).
    POST /auth/logout  -> clears the refresh cookie (same cookie options).
- Rotate refresh token on login/password change and invalidate old ones server-side.
----------------------------------------------------------------- */
