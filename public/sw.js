const shell = "apex-public-v1",
  assets = [
    "/offline.html",
    "/formula-sheet",
    "/notes.js",
    "/apex-192.png",
    "/apex-512.png",
    "/manifest.webmanifest",
  ];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(shell)
      .then((cache) => cache.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin || e.request.method !== "GET") return;
  if (assets.includes(u.pathname) || e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then(async (r) => {
          if (assets.includes(u.pathname) && !u.search && r.ok && !r.redirected)
            await (await caches.open(shell)).put(u.pathname, r.clone());
          return r;
        })
        .catch(() =>
          caches.match(
            assets.includes(u.pathname) ? u.pathname : "/offline.html",
          ),
        ),
    );
  }
});
self.addEventListener("push", (e) => {
  let test = false;
  try {
    test = e.data?.json()?.test === true;
  } catch {}
  e.waitUntil(
    (async () => {
      await self.registration.showNotification("ApexJEE Maths", {
        body: test
          ? "Test alert received. Class and homework alerts are ready."
          : "A class or homework update is ready.",
        icon: "/apex-192.png",
        tag: test ? "device-test" : "learning",
        data: { test },
      });
      if (test)
        for (const tab of await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        }))
          tab.postMessage("apex-test-received");
    })(),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.openWindow(
      e.notification.data?.test ? "/learn?tab=offline" : "/learn",
    ),
  );
});
importScripts("/notes.js");
self.addEventListener("sync", (e) => {
  if (e.tag === "apex-notes") e.waitUntil(syncNotes());
});
