"use client";

import { useEffect, useRef } from "react";
import Icon from "@/components/icon";
import type { Destination } from "@/lib/campus-data";

export type SearchShortcut = "home";

type CampusSearchOverlayProps = {
  query: string;
  results: Destination[];
  recentDestinations: Destination[];
  suggestedDestinations: Destination[];
  homeDestination: Destination | null;
  pendingShortcut: SearchShortcut | null;
  locatingHome: boolean;
  homeLocationError: string | null;
  historyExpanded: boolean;
  loading: boolean;
  error: string | null;
  storageError: string | null;
  notice: string | null;
  onQueryChange: (query: string) => void;
  onClose: () => void;
  onSelectDestination: (destination: Destination) => void;
  onShortcutClick: (shortcut: SearchShortcut) => void;
  onShowMore: () => void;
};

export default function CampusSearchOverlay({
  query,
  results,
  recentDestinations,
  suggestedDestinations,
  homeDestination,
  pendingShortcut,
  locatingHome,
  homeLocationError,
  historyExpanded,
  loading,
  error,
  storageError,
  notice,
  onQueryChange,
  onClose,
  onSelectDestination,
  onShortcutClick,
  onShowMore,
}: CampusSearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasQuery = query.trim().length > 0;
  const sourceDestinations = hasQuery
    ? results
    : recentDestinations.length > 0
      ? recentDestinations
      : suggestedDestinations;
  const visibleDestinations =
    hasQuery || historyExpanded
      ? sourceDestinations
      : sourceDestinations.slice(0, 5);
  const sectionTitle = hasQuery
    ? "Search results"
    : recentDestinations.length > 0
      ? "Recent"
      : "Explore places";
  const canShowMore =
    !hasQuery && sourceDestinations.length > visibleDestinations.length;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <section
      className="campus-search-screen"
      role="dialog"
      aria-modal="true"
      aria-label="Search campus"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <header className="campus-search-header">
        <button
          className="campus-search-back"
          type="button"
          aria-label="Back to map"
          onClick={onClose}
        >
          <Icon name="back" size={28} />
        </button>
        <div className="campus-search-field">
          <input
            ref={inputRef}
            type="text"
            autoComplete="off"
            aria-label="Search campus destinations"
            placeholder="Search here"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          {query && (
            <button
              className="campus-search-clear"
              type="button"
              aria-label="Clear search"
              onClick={() => onQueryChange("")}
            >
              <Icon name="close" size={22} />
            </button>
          )}
          <button
            className="campus-search-mic"
            type="button"
            aria-label="Voice search"
          >
            <Icon name="mic" size={26} />
          </button>
        </div>
      </header>

      <div className="campus-search-shortcuts" aria-label="Saved places">
        <button
          className="campus-search-shortcut"
          type="button"
          onClick={() => onShortcutClick("home")}
          disabled={locatingHome}
          aria-busy={locatingHome}
        >
          <span className="campus-search-shortcut-icon">
            <Icon name="home" size={25} />
          </span>
          <span className="campus-search-shortcut-copy">
            <strong>Home</strong>
            <small>
              {locatingHome
                ? "Getting your location…"
                : homeDestination
                  ? "Saved location"
                  : "Use my current location"}
            </small>
          </span>
        </button>
      </div>

      {pendingShortcut && locatingHome && (
        <p className="campus-search-notice" role="status">
          Getting your current location to save as Home. Allow precise location
          access if your browser asks.
        </p>
      )}
      {pendingShortcut && !locatingHome && homeLocationError && (
        <p className="campus-search-storage-error" role="alert">
          {homeLocationError} Tap Home to try again.
        </p>
      )}
      {notice && <p className="campus-search-notice" role="status">{notice}</p>}
      {storageError && (
        <p className="campus-search-storage-error" role="status">{storageError}</p>
      )}

      <div className="campus-search-section-heading">
        <h2>{sectionTitle}</h2>
        <span
          className="campus-search-info"
          title="Recent places are saved on this device."
        >
          <Icon name="info" size={22} />
        </span>
      </div>

      <div className="campus-search-results">
        {loading && <p className="campus-search-message">Loading campus places…</p>}
        {!loading && error && (
          <p className="campus-search-message" role="alert">{error}</p>
        )}
        {!loading && !error && visibleDestinations.map((destination) => (
          <button
            className="campus-search-place"
            type="button"
            key={destination.id}
            onClick={() => onSelectDestination(destination)}
          >
            <span className="campus-search-history-icon">
              <Icon
                name={hasQuery ? "search" : recentDestinations.length > 0 ? "history" : "place"}
                size={25}
              />
            </span>
            <span className="campus-search-place-copy">
              <strong>{destination.name}</strong>
              <small>{destination.subtitle}</small>
            </span>
          </button>
        ))}
        {!loading && !error && visibleDestinations.length === 0 && (
          <p className="campus-search-message">
            {hasQuery
              ? "No campus places match your search."
              : "Your recent places will appear here."}
          </p>
        )}
      </div>

      {canShowMore && (
        <button
          className="campus-search-more-history"
          type="button"
          onClick={onShowMore}
        >
          {recentDestinations.length > 0
            ? "More from recent history"
            : "More campus places"}
        </button>
      )}
    </section>
  );
}
