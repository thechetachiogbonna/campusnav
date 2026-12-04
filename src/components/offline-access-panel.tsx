"use client";

import Icon from "@/components/icon";

type OfflineAccessPanelProps = {
  isOpen: boolean;
  isOnline: boolean;
  serviceWorkerReady: boolean;
  serviceWorkerError: string | null;
  campusDataReady: boolean;
  isUsingOfflineData: boolean;
  lastUpdatedAt: number | null;
  savedPlacesCount: number;
  savedPlacesError: string | null;
  updateError: string | null;
  isUpdating: boolean;
  onClose: () => void;
  onUpdate: () => void;
};

export default function OfflineAccessPanel({
  isOpen,
  isOnline,
  serviceWorkerReady,
  serviceWorkerError,
  campusDataReady,
  isUsingOfflineData,
  lastUpdatedAt,
  savedPlacesCount,
  savedPlacesError,
  updateError,
  isUpdating,
  onClose,
  onUpdate,
}: OfflineAccessPanelProps) {
  if (!isOpen) return null;

  const updatedAtLabel =
    lastUpdatedAt === null
      ? "Not saved yet"
      : new Intl.DateTimeFormat(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(lastUpdatedAt);
  const statusTitle = !isOnline
    ? campusDataReady
      ? "Saved campus places are available"
      : "You are offline"
    : campusDataReady
      ? serviceWorkerReady
        ? "Offline access is ready"
        : "Campus places are saved"
      : "Connect and save campus places";

  return (
    <div
      className="offline-access-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="offline-access-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="offline-access-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="offline-access-header">
          <div>
            <span className="modal-kicker">CAMPUSNAV</span>
            <h2 id="offline-access-title">Offline access</h2>
          </div>
          <button
            type="button"
            className="offline-access-close"
            aria-label="Close offline access"
            onClick={onClose}
          >
            <Icon name="close" size={24} />
          </button>
        </header>

        <div className={`offline-status-card${isOnline ? " is-online" : ""}`}>
          <span className="offline-status-icon">
            <Icon name={isOnline ? "wifi" : "wifiOff"} size={25} />
          </span>
          <div>
            <strong>{statusTitle}</strong>
            <p>
              {isUsingOfflineData
                ? "Showing the campus data saved on this device."
                : isOnline
                  ? "Campus places refresh when you are connected."
                  : campusDataReady
                    ? "Search and saved places still work without a connection."
                    : "Previously saved campus places will appear here."}
            </p>
          </div>
        </div>

        <div className="offline-access-stats">
          <div>
            <span>Campus places</span>
            <strong>{campusDataReady ? "Saved" : "Not saved"}</strong>
          </div>
          <div>
            <span>Saved places</span>
            <strong>{savedPlacesCount}</strong>
          </div>
          <div>
            <span>Last updated</span>
            <strong>{updatedAtLabel}</strong>
          </div>
          <div>
            <span>App shell</span>
            <strong>{serviceWorkerReady ? "Cached" : "Not ready"}</strong>
          </div>
        </div>

        <div className="offline-limits">
          <h3>What works offline</h3>
          <p>
            Campus place search and locally saved places. Your location may
            still be available if your browser and device support GPS.
          </p>
          <h3>What needs a connection</h3>
          <p>
            Street and satellite map imagery and new route calculations. Map
            tiles are not downloaded or cached. An already-loaded route may
            continue using GPS while this page stays open, but offline route
            calculation is not available yet.
          </p>
        </div>

        {(serviceWorkerError || savedPlacesError || updateError) && (
          <div className="offline-access-error" role="alert">
            {[serviceWorkerError, savedPlacesError, updateError]
              .filter((message): message is string => Boolean(message))
              .join(" ")}
          </div>
        )}

        <button
          type="button"
          className="offline-update-button"
          disabled={!isOnline || isUpdating}
          onClick={() => void onUpdate()}
        >
          <Icon name={isUpdating ? "sync" : "download"} size={21} />
          {isUpdating
            ? "Saving campus places…"
            : campusDataReady
              ? "Update offline campus places"
              : "Save campus places for offline use"}
        </button>
        {!serviceWorkerReady && !serviceWorkerError && (
          <p className="offline-access-footnote">
            The app shell is being prepared for offline opening.
          </p>
        )}
      </section>
    </div>
  );
}
