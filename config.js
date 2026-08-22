export const BASE_URL = "";
// export const BASE_URL = "http://localhost:3000"; // Update this port if your backend runs on a different port
export const VERSION_URL = "/api";

const profileImageMode =
  typeof import.meta !== "undefined" &&
  import.meta.env?.VITE_PROFILE_IMAGE_MODE;
export const PROFILE_IMAGE_USE_FULL_URL =
  String(profileImageMode).toLowerCase() === "absolute";
