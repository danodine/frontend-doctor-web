const KEY = "token";
const USER_TYPE_KEY = "userType";
const ADMIN_KEY = "adminToken";

export const setToken = (token) => localStorage.setItem(KEY, token);
export const getToken = () => localStorage.getItem(KEY);
export const removeToken = () => {
  localStorage.removeItem(KEY);
  localStorage.removeItem(USER_TYPE_KEY);
};

export const setUserType = (type) => localStorage.setItem(USER_TYPE_KEY, type);
export const getUserType = () => localStorage.getItem(USER_TYPE_KEY);
export const removeUserType = () => localStorage.removeItem(USER_TYPE_KEY);

// Admin sessions use a separate key so logging into admin can't clobber a
// doctor/secretary session in the same browser, and vice versa.
export const setAdminToken = (token) => localStorage.setItem(ADMIN_KEY, token);
export const getAdminToken = () => localStorage.getItem(ADMIN_KEY);
export const removeAdminToken = () => localStorage.removeItem(ADMIN_KEY);

// Refresh tokens (short-lived-access-token scheme). Kept per session type, in
// parallel with the access-token keys above.
const REFRESH_KEY = "refreshToken";
const ADMIN_REFRESH_KEY = "adminRefreshToken";

export const setRefreshToken = (t) => localStorage.setItem(REFRESH_KEY, t);
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);
export const removeRefreshToken = () => localStorage.removeItem(REFRESH_KEY);

export const setAdminRefreshToken = (t) => localStorage.setItem(ADMIN_REFRESH_KEY, t);
export const getAdminRefreshToken = () => localStorage.getItem(ADMIN_REFRESH_KEY);
export const removeAdminRefreshToken = () => localStorage.removeItem(ADMIN_REFRESH_KEY);
