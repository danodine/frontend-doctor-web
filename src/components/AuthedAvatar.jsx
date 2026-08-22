import { useState, useEffect } from "react";
import api from "../utils/axiosInstance";

// Renders a PRIVATE profile photo (patient / secretary). The photo endpoint gates
// those behind authentication, and an <img src> can't send the auth header — so
// we fetch the bytes WITH the token (via the axios instance) and display a blob
// URL. On ANY failure (no src, network, 401) we render `fallback` (initials), so
// a photo can never break the surrounding UI. Doctor photos are public and should
// keep using a plain <img>, not this component.
//
// `src` is the value from getProfileImageUrl(...) — e.g. "/api/files/profile-photo/<id>".
export default function AuthedAvatar({ src, alt = "", className, fallback = null }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setBlobUrl(null);
    setFailed(false);
    if (!src) {
      setFailed(true);
      return undefined;
    }
    // Extract the fileId so the request goes through the axios instance (which
    // adds the auth header + base URL) regardless of how `src` was built.
    const fileId = String(src).split("?")[0].split("/").pop();
    let cancelled = false;
    let objectUrl;
    api
      .get(`/files/profile-photo/${fileId}`, { responseType: "blob" })
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (failed || !blobUrl) return fallback;
  return <img src={blobUrl} alt={alt} className={className} />;
}
