"use client";

import type { PointerEvent } from "react";
import Icon from "@/components/icon";
import {
  categories,
  getDestinationDisplaySubtitle,
  isSurveyDestination,
  type Destination,
} from "@/lib/campus-data";

type DestinationSheetProps = {
  activeTab: string;
  isActive: boolean;
  isDragging: boolean;
  sheetOpen: boolean;
  sheetHeight: number | null;
  categoryTitle: string | null;
  listedDestinations: Destination[];
  locationsLoading: boolean;
  locationsError: string | null;
  nearbyStatus?: string | null;
  onRetryNearby?: () => void;
  saved: string[];
  onBeginDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onMoveDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onEndDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onToggleSize: () => void;
  onCloseCategory: () => void;
  onToggleSaved: (id: string) => void;
  onChooseDestination: (destination: Destination) => void;
  onStartRoute: (destination: Destination) => void;
  onShowDetails: (destination: Destination) => void;
};

export default function DestinationSheet({
  activeTab,
  isActive,
  isDragging,
  sheetOpen,
  sheetHeight,
  categoryTitle,
  listedDestinations,
  locationsLoading,
  locationsError,
  nearbyStatus,
  onRetryNearby,
  saved,
  onBeginDrag,
  onMoveDrag,
  onEndDrag,
  onToggleSize,
  onCloseCategory,
  onToggleSaved,
  onChooseDestination,
  onStartRoute,
  onShowDetails,
}: DestinationSheetProps) {
  return (
    <section
      className={`destination-sheet${sheetOpen ? "" : " sheet-closed"}${isDragging ? " sheet-dragging" : ""}${sheetHeight !== null && sheetHeight > 230 ? " sheet-expanded" : ""}`}
      aria-label={categoryTitle === "Nearby places" ? categoryTitle : categoryTitle ? `${categoryTitle} places` : "Nearby campus places"}
      aria-hidden={!isActive}
      inert={!isActive}
      style={sheetHeight === null ? undefined : { height: `${sheetHeight}px` }}
    >
      <button
        className="sheet-handle"
        aria-label="Drag to resize destination list"
        aria-expanded={sheetOpen}
        onPointerDown={onBeginDrag}
        onPointerMove={onMoveDrag}
        onPointerUp={onEndDrag}
        onPointerCancel={onEndDrag}
        onClick={onToggleSize}
      >
        <span />
      </button>
      <div className="sheet-heading">
        <h1>
          {categoryTitle ??
            (activeTab === "Saved" ? "Saved places" : "Surveyed places")}
        </h1>
        {categoryTitle ? (
          <button
            className="category-results-close"
            type="button"
            aria-label={`Close ${categoryTitle} results`}
            onClick={onCloseCategory}
          >
            <Icon name="close" size={26} />
          </button>
        ) : (
          <div className="campus-context"><Icon name="place" size={18} /> ESUT</div>
        )}
      </div>
      <div className="destination-list">
        {categoryTitle === "Nearby places" && (
          <div className="nearby-source-note">
            Places from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>. Your approximate location is sent to the Overpass service while this list is open.
          </div>
        )}
        {nearbyStatus && (
          <div className="empty-state" role="status">
            {nearbyStatus}
            {onRetryNearby && <button type="button" className="location-refetch-button" onClick={onRetryNearby}>Try again</button>}
          </div>
        )}
        {listedDestinations.map((destination) => {
          const isSurvey = isSurveyDestination(destination);
          const subtitle = getDestinationDisplaySubtitle(destination);
          const categoryLabel = categories.find(
            (category) => category.id === destination.category,
          )?.label;
          return (
            <article className="destination-card" key={destination.id}>
              <div className="card-top">
                <div className="destination-image" aria-hidden="true">
                  <Icon name="place" size={34} />
                </div>
                <div className="destination-copy">
                  <h2>{destination.name}</h2>
                  {subtitle && <p>{subtitle}</p>}
                  {((categoryLabel && destination.category !== "survey") ||
                    (!isSurvey &&
                      (destination.accuracyMeters !== null ||
                        destination.status))) && (
                    <div className="tag-row">
                      {categoryLabel && destination.category !== "survey" && (
                        <span className="distance-tag">
                          <Icon name="place" size={18} />
                          {categoryLabel}
                        </span>
                      )}
                      {!isSurvey && destination.accuracyMeters !== null && (
                        <span className="status-tag">
                          GPS ±{destination.accuracyMeters.toFixed(1)} m
                        </span>
                      )}
                      {!isSurvey && (
                        <span className="status-tag">{destination.status}</span>
                      )}
                    </div>
                  )}
                </div>
                {!destination.id.startsWith("osm-") && (
                  <button
                    className={`save-button${saved.includes(destination.id) ? " is-saved" : ""}`}
                    aria-label={saved.includes(destination.id) ? "Remove saved place" : "Save place"}
                    onClick={() => onToggleSaved(destination.id)}
                  >
                    <Icon name="bookmark" size={28} />
                  </button>
                )}
              </div>
              <div className="card-actions">
                <button
                  className="directions-button"
                  onClick={() => {
                    onChooseDestination(destination);
                    onStartRoute(destination);
                  }}
                >
                  <Icon name="turn" size={23} />Directions
                </button>
                <button className="details-button" onClick={() => onShowDetails(destination)}>
                  <Icon name="info" size={23} />Details
                </button>
              </div>
            </article>
          );
        })}
        {listedDestinations.length === 0 && !nearbyStatus && (
          <div className="empty-state" role={locationsError ? "alert" : "status"}>
            {locationsError
              ? "Campus locations could not be loaded from the database."
              : locationsLoading
                ? "Loading campus places…"
                : categoryTitle === "Nearby places"
                  ? "No named OpenStreetMap places found nearby."
                  : categoryTitle
                  ? `No published places in ${categoryTitle.toLowerCase()} yet.`
                  : activeTab === "Saved"
                    ? "You have not saved any places yet."
                    : "No surveyed places match your search."}
          </div>
        )}
      </div>
    </section>
  );
}
