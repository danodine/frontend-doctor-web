/* HeiDock doctor/secretary Web Push service worker.
   Shows a browser notification when the backend pushes one, and focuses the
   portal (navigating to a deep-link URL if provided) when it's clicked. */

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_e) {
    payload = { title: "HeiDock", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "HeiDock";
  const options = {
    body: payload.body || "",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: payload.data || {},
    // Collapse repeats about the same appointment into one notification.
    tag: (payload.data && payload.data.appointmentId) || undefined,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || "/notificaciones";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if ("navigate" in client) client.navigate(targetUrl).catch(() => {});
            return client.focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
        return undefined;
      }),
  );
});
