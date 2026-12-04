const SHELL_CACHE = "campusnav-shell-v1";
const ASSET_CACHE = "campusnav-assets-v1";
const APP_SHELL_URLS = [
  "/",
  "/explore",
  "/login",
  "/register",
  "/manifest.webmanifest",
  "/icons/campusnav.svg",
];
const APP_PAGE_PATHS = new Set(["/", "/explore", "/login", "/register"]);

async function cacheAppShell() {
  const shellCache = await caches.open(SHELL_CACHE);

  for (const url of APP_SHELL_URLS) {
    try {
      const response = await fetch(url);
      if (response.ok) await shellCache.put(url, response);
    } catch (error) {
      console.error(`CampusNav could not cache ${url}.`, error);
    }
  }

  const assetUrls = new Set();
  for (const pageUrl of ["/", "/explore", "/login", "/register"]) {
    const document = await shellCache.match(pageUrl);
    if (!document) continue;
    const html = await document.text();
    for (const match of html.matchAll(
      /(?:src|href)=["']([^"']*\/_next\/static\/[^"']+)["']/g,
    )) {
      assetUrls.add(new URL(match[1], self.location.origin).href);
    }
  }
  const assetCache = await caches.open(ASSET_CACHE);

  await Promise.all(
    assetUrls.map(async (url) => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        await assetCache.put(url, response.clone());

        if (response.headers.get("content-type")?.includes("text/css")) {
          const css = await response.text();
          const fontUrls = Array.from(
            css.matchAll(/url\(["']?(\/_next\/static\/[^)"']+)["']?\)/g),
            (match) => new URL(match[1], self.location.origin).href,
          );
          await Promise.all(
            fontUrls.map(async (fontUrl) => {
              try {
                const fontResponse = await fetch(fontUrl);
                if (fontResponse.ok) {
                  await assetCache.put(fontUrl, fontResponse);
                }
              } catch (error) {
                console.error("CampusNav could not cache an app font.", error);
              }
            }),
          );
        }
      } catch (error) {
        console.error("CampusNav could not cache an app asset.", error);
      }
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    cacheAppShell().then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter(
              (cacheName) =>
                cacheName.startsWith("campusnav-") &&
                cacheName !== SHELL_CACHE &&
                cacheName !== ASSET_CACHE,
            )
            .map((cacheName) => caches.delete(cacheName)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok && APP_PAGE_PATHS.has(url.pathname)) {
            try {
              const cache = await caches.open(SHELL_CACHE);
              await cache.put(url.pathname, response.clone());
            } catch (error) {
              console.error("CampusNav could not update the cached app shell.", error);
            }
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = APP_PAGE_PATHS.has(url.pathname)
            ? await caches.match(url.pathname)
            : null;
          return (
            cachedPage ??
            new Response("CampusNav is offline. Reconnect and try again.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            try {
              const cache = await caches.open(ASSET_CACHE);
              await cache.put(request, response.clone());
            } catch (error) {
              console.error("CampusNav could not cache an app asset.", error);
            }
          }
          return response;
        })
        .catch(async (error) => {
          const cached = await caches.match(request);
          if (cached) return cached;
          throw error;
        }),
    );
  }
});
