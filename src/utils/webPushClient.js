// Web Push subscription for the doctor/secretary portal. Registers the service
// worker, asks for notification permission, subscribes with the backend's VAPID
// public key, and stores the subscription server-side so notify.js can reach
// this browser. Everything is best-effort — push is an enhancement, never a
// blocker for using the app.
import api from "./axiosInstance";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function isWebPushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

let registrationPromise = null;
function getRegistration() {
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker.register("/push-sw.js");
  }
  return registrationPromise;
}

/**
 * Ensure this browser is subscribed to web push for the logged-in doctor/
 * secretary. Safe to call repeatedly (it reuses an existing subscription).
 * Returns true if subscribed, false if unsupported/denied/failed.
 */
export async function subscribeToWebPush() {
  if (!isWebPushSupported()) return false;
  if (Notification.permission === "denied") return false;

  try {
    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (permission !== "granted") return false;

    const registration = await getRegistration();
    await navigator.serviceWorker.ready;

    const { data } = await api.get("/web-push/vapid-public-key");
    const publicKey = data?.data?.publicKey;
    if (!publicKey) return false;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const json = subscription.toJSON();
    await api.post("/web-push/subscribe", {
      endpoint: json.endpoint,
      keys: json.keys,
    });
    return true;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[webPush] subscribe failed:", err?.message);
    return false;
  }
}

/** Remove this browser's subscription (call on logout). Best-effort. */
export async function unsubscribeFromWebPush() {
  if (!isWebPushSupported()) return;
  try {
    const registration =
      await navigator.serviceWorker.getRegistration("/push-sw.js");
    const subscription =
      registration && (await registration.pushManager.getSubscription());
    if (subscription) {
      const json = subscription.toJSON();
      await api
        .delete("/web-push/subscribe", { data: { endpoint: json.endpoint } })
        .catch(() => {});
      await subscription.unsubscribe().catch(() => {});
    }
  } catch (_err) {
    /* noop */
  }
}
