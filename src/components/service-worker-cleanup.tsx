"use client";

import { useEffect } from "react";

export default function ServiceWorkerCleanup() {
  useEffect(() => {
    async function removeLegacyOfflineData() {
      try {
        if ("serviceWorker" in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          const appScope = new URL("/", window.location.origin).href;
          await Promise.all(
            registrations
              .filter((registration) => registration.scope === appScope)
              .map((registration) => registration.unregister()),
          );
        }

        if ("caches" in window) {
          const cacheNames = await caches.keys();
          await Promise.all(
            cacheNames
              .filter((name) => name.startsWith("campusnav-"))
              .map((name) => caches.delete(name)),
          );
        }

        if ("indexedDB" in window) {
          await new Promise<void>((resolve, reject) => {
            const request = indexedDB.deleteDatabase("campusnav-offline");
            request.onsuccess = () => resolve();
            request.onerror = () =>
              reject(
                request.error ??
                  new Error("Legacy offline campus data could not be removed."),
              );
            request.onblocked = () =>
              reject(new Error("Close other CampusNav tabs to clear old offline data."));
          });
        }
      } catch (error: unknown) {
        console.error("CampusNav could not remove legacy offline data.", error);
      }
    }

    void removeLegacyOfflineData();
  }, []);

  return null;
}
