// Service Worker for YTK Portal Background Push Notifications (Android & iOS PWA)

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "YTK Portal Task Alert",
    body: "You have a new task notification.",
    url: "/tasks",
    tag: "ytk-task-alert",
    taskId: null,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title: parsed.title || payload.title,
          body: parsed.body || payload.body,
          url: parsed.url || payload.url,
          tag: parsed.tag || payload.tag,
          taskId: parsed.taskId || null,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: "/logo.png",
    badge: "/logo.png",
    tag: payload.tag,
    renotify: true,
    requireInteraction: false,
    vibrate: [180, 90, 180],
    actions: [
      {
        action: "show_task",
        title: "Show Task",
      },
    ],
    data: {
      url: payload.url || "/tasks",
      taskId: payload.taskId || null,
    },
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, options).catch(() => {
      const fallbackOptions = {
        body: options.body,
        icon: options.icon,
        badge: options.badge,
        tag: options.tag,
        renotify: options.renotify,
        vibrate: options.vibrate,
        data: options.data,
      };
      return self.registration.showNotification(payload.title, fallbackOptions);
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const rawUrl = notifData.url || "/tasks";
  const taskId = notifData.taskId || null;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        const targetHref = new URL(rawUrl, self.location.origin).href;
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            return client.focus().then((focused) => {
              if (focused) {
                focused.postMessage({
                  type: "YTK_SHOW_TASK",
                  url: targetHref,
                  taskId,
                });
                if ("navigate" in focused && focused.url !== targetHref) {
                  return focused.navigate(targetHref);
                }
              }
              return focused;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetHref);
        }
        return undefined;
      })
  );
});
