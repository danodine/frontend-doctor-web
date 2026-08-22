// src/utils/axiosInstance.js
import axios from "axios";
import { BASE_URL, VERSION_URL } from "../../config";
import {
  setToken,
  getRefreshToken,
  setRefreshToken,
  removeToken,
  removeRefreshToken,
  setAdminToken,
  getAdminRefreshToken,
  setAdminRefreshToken,
  removeAdminToken,
  removeAdminRefreshToken,
} from "./tokenStorage";

// Single-flight refresh: many requests can 401 at once when the access token
// expires; they all await the same in-flight refresh instead of stampeding.
let refreshPromise = null;

async function refreshAccessToken(isAdmin) {
  const rt = isAdmin ? getAdminRefreshToken() : getRefreshToken();
  if (!rt) throw new Error("No refresh token");
  // Bare axios (not axiosInstance) so this call itself isn't intercepted.
  const { data } = await axios.post(`${BASE_URL}${VERSION_URL}/auth/refresh`, {
    refreshToken: rt,
  });
  const newAccess = data?.token;
  const newRefresh = data?.refreshToken;
  if (!newAccess) throw new Error("Refresh failed");
  if (isAdmin) {
    setAdminToken(newAccess);
    if (newRefresh) setAdminRefreshToken(newRefresh);
  } else {
    setToken(newAccess);
    if (newRefresh) setRefreshToken(newRefresh);
  }
  return newAccess;
}

// === CURRENT MODE (Option A) ====================================
// - We do NOT use cookies or withCredentials.
// - Access token is stored in localStorage and sent via Authorization header.
// - CORS can allow '*' (but it's better to whitelist); credentials are OFF.
// ================================================================

const axiosInstance = axios.create({
  baseURL: `${BASE_URL}${VERSION_URL}`,
  // IMPORTANT: keep credentials OFF in your current setup.
  // If you turn this on without fixing server CORS, the browser will block.
  withCredentials: false,
});

// Admin requests use a separate stored token (see utils/tokenStorage.js) so an
// admin login can't clobber a doctor/secretary session in the same browser.
// Covers both /admin*, /admins* and the /auth/admin/* auth routes.
function isAdminRequest(url = "") {
  return url.startsWith("/admin") || url.startsWith("/auth/admin");
}

// Attach bearer if present
axiosInstance.interceptors.request.use((cfg) => {
  const token = isAdminRequest(cfg.url)
    ? localStorage.getItem("adminToken")
    : localStorage.getItem("token");
  if (token) {
    cfg.headers.Authorization = `Bearer ${token}`;
  }

  // Tell the backend which language to return server-translated messages in
  // (errors, etc.). languageSlice persists the choice to localStorage, so we
  // read it here without importing the store (avoids a circular import).
  const lang = localStorage.getItem("language");
  cfg.headers["Accept-Language"] = lang === "en" ? "en" : "es";

  // Add cache-busting headers for secretary appointments to prevent 304 responses
  if (cfg.url?.includes('/secretaries/me/appointments')) {
    cfg.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    cfg.headers['Pragma'] = 'no-cache';
    cfg.headers['Expires'] = '0';
  }
  
  return cfg;
});

// Handle 429 (Too Many Requests) and other errors with retry logic
axiosInstance.interceptors.response.use(
  (res) => {
    // Any response carrying a refresh token (login / refresh) → persist it to
    // the right session key so the 401 handler can use it later.
    const rt = res?.data?.refreshToken;
    if (rt) {
      if (isAdminRequest(res.config?.url)) setAdminRefreshToken(rt);
      else setRefreshToken(rt);
    }
    return res;
  },
  async (err) => {
    const status = err?.response?.status;
    const config = err?.config;
    const headers = err?.response?.headers || {};

    const url = String(config?.url || "");

    // 403 ACCOUNT_BLOCKED → an admin blocked this user mid-session. Clear the
    // session and bounce to login so they can't keep using the app. (Login
    // requests are exempt so the login screen can show the blocked message.)
    if (status === 403 && err?.response?.data?.code === "ACCOUNT_BLOCKED" && !url.includes("/auth/")) {
      const isAdmin = isAdminRequest(config?.url);
      if (isAdmin) {
        removeAdminToken();
        removeAdminRefreshToken();
      } else {
        removeToken();
        removeRefreshToken();
      }
      if (typeof window !== "undefined") {
        const loginPath = isAdmin ? "/admin/login" : "/login";
        if (!window.location.pathname.startsWith(loginPath)) {
          window.location.assign(`${loginPath}?blocked=1`);
        }
      }
      return Promise.reject(err);
    }

    // 401 → the short access token likely expired. Refresh (once) and retry.
    // Skip auth endpoints themselves (login 401 = bad credentials, not expiry).
    if (
      status === 401 &&
      config &&
      !config._retryAuth &&
      !url.includes("/auth/")
    ) {
      config._retryAuth = true;
      const isAdmin = isAdminRequest(config.url);
      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken(isAdmin).finally(() => {
            refreshPromise = null;
          });
        }
        const newAccess = await refreshPromise;
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${newAccess}`;
        return axiosInstance(config);
      } catch (_refreshErr) {
        // Refresh failed → the session is truly over; clear tokens so the app's
        // route guards send the user back to login.
        if (isAdmin) {
          removeAdminToken();
          removeAdminRefreshToken();
        } else {
          removeToken();
          removeRefreshToken();
        }
        return Promise.reject(err);
      }
    }
    
    // Handle 429 (Too Many Requests) with automatic retry
    if (status === 429) {
      const retryCount = config._retryCount || 0;
      const maxRetries = 2; // Reduced to 2 since backend limits are more reasonable now
      
      // Try to get retry delay from RateLimit-Reset header (timestamp) or Retry-After header (seconds)
      let delay = 1000; // Default 1 second
      
      // Check RateLimit-Reset header (Unix timestamp)
      const rateLimitReset = headers?.['ratelimit-reset'] || headers?.['RateLimit-Reset'];
      if (rateLimitReset) {
        const resetTime = parseInt(rateLimitReset) * 1000; // Convert to milliseconds
        const now = Date.now();
        delay = Math.max(1000, resetTime - now); // Wait until reset time, minimum 1 second
      }
      // Fallback to Retry-After header (seconds)
      else {
        const retryAfter = headers?.['retry-after'] || headers?.['Retry-After'];
        if (retryAfter) {
          delay = parseInt(retryAfter) * 1000;
        } else {
          // Exponential backoff as last resort
          delay = Math.pow(2, retryCount) * 1000;
        }
      }
      
      if (retryCount < maxRetries) {
        config._retryCount = retryCount + 1;
        await new Promise(resolve => setTimeout(resolve, delay));
        return axiosInstance(config);
      }
    }
    
    // In current mode, we won't try cookie-based refresh here.
    // Just forward the error; slices/components can decide what to do.
    return Promise.reject(err);
  }
);

// --- Queue-backed API (deduplication + cache) to prevent 429 from duplicate calls ---
import { requestWithRetry, clearRequestCache } from "./requestQueue";

const CACHE_TTL_SHORT = 10000;   // 10s for list endpoints
const CACHE_TTL_ME = 30000;      // 30s for /me and stable profile endpoints

function getCacheTTL(url) {
  if (!url || typeof url !== "string") return CACHE_TTL_SHORT;
  if (url.includes("/me") || url.includes("/me/")) return CACHE_TTL_ME;
  return CACHE_TTL_SHORT;
}

const api = {
  get: (url, config = {}) => {
    const cacheTTL = config.cacheTTL ?? getCacheTTL(url);
    return requestWithRetry(
      { ...config, method: "GET", url },
      axiosInstance,
      {
        cache: true,
        cacheTTL,
        maxRetries: 2,
        retryOn: [429, 500, 502, 503, 504],
        exponentialBackoff: true,
      }
    );
  },
  post: (url, data, config = {}) =>
    requestWithRetry(
      { ...config, method: "POST", url, data },
      axiosInstance,
      { cache: false, maxRetries: 1, retryOn: [429], exponentialBackoff: true }
    ),
  patch: (url, data, config = {}) =>
    requestWithRetry(
      { ...config, method: "PATCH", url, data },
      axiosInstance,
      { cache: false, maxRetries: 1, retryOn: [429], exponentialBackoff: true }
    ),
  put: (url, data, config = {}) =>
    requestWithRetry(
      { ...config, method: "PUT", url, data },
      axiosInstance,
      { cache: false, maxRetries: 1, retryOn: [429], exponentialBackoff: true }
    ),
  delete: (url, config = {}) =>
    requestWithRetry(
      { ...config, method: "DELETE", url },
      axiosInstance,
      { cache: false, maxRetries: 1, retryOn: [429], exponentialBackoff: true }
    ),
  /** Invalidate cached GET requests (e.g. after mutations). Pattern can be "/doctors/me" or "/schedules". */
  clearCache: (pattern) => clearRequestCache(pattern),
};

export { axiosInstance };
export default api;

/* ----------------------------------------------------------------
[SAFE-UPGRADE NOTES] (Option B: cookie-based refresh)
When you migrate to a safer scheme:

1) Change to:
   const axiosInstance = axios.create({
     baseURL: `${BASE_URL}${VERSION_URL}`,
     withCredentials: true, // allow HttpOnly refresh cookies
   });

2) Update server CORS:
   - Access-Control-Allow-Origin: <your exact origin>, not '*'
   - Access-Control-Allow-Credentials: true

3) Add a refresh flow here on 401:
   - POST `${BASE_URL}${VERSION_URL}/auth/refresh` with { withCredentials: true }
   - Take { token } from response, store in memory/localStorage
   - Retry the original request with the new Authorization header

4) Keep normal API calls without withCredentials flags.
   Only the refresh/logout endpoints rely on cookies.
----------------------------------------------------------------- */
