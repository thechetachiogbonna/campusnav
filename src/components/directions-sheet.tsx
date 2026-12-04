"use client";

import type { PointerEvent } from "react";
import Icon from "@/components/icon";
import {
  routeChoices,
  type Destination,
} from "@/lib/campus-data";
import {
  formatRouteDistance,
  formatRouteDuration,
} from "@/lib/route-formatters";
import type { CampusRoute, RouteMode } from "@/lib/campus-routing";

type DirectionsSheetProps = {
  route: Destination;
  routeStops: Destination[];
  routeMode: RouteMode;
  routeOriginIsUser: boolean;
  routeOriginLabel: string;
  locationError: string | null;
  locationAccuracyWarning: string | null;
  isLocating: boolean;
  routeLoading: boolean;
  routeError: string | null;
  routePlan: CampusRoute | null;
  routeDetailsOpen: boolean;
  isDragging: boolean;
  sheetHeight: number | null;
  navigationStarted: boolean;
  navigationError: string | null;
  activeManeuverIndex: number;
  remainingDistanceKm: number;
  remainingDurationSeconds: number;
  navigationStarting: boolean;
  onBeginDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onMoveDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onEndDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onToggleDetails: () => void;
  onAddStop: () => void;
  onClose: () => void;
  onModeChange: (mode: RouteMode) => void;
  onLocateUser: () => void;
  onRefetchLocation: () => void;
  onChangeOrigin: () => void;
  onRetry: () => void;
  onStartNavigation: () => void;
  onEndNavigation: () => void;
};

export default function DirectionsSheet({
  route,
  routeStops,
  routeMode,
  routeOriginIsUser,
  routeOriginLabel,
  locationError,
  locationAccuracyWarning,
  isLocating,
  routeLoading,
  routeError,
  routePlan,
  routeDetailsOpen,
  isDragging,
  sheetHeight,
  navigationStarted,
  navigationError,
  activeManeuverIndex,
  remainingDistanceKm,
  remainingDurationSeconds,
  navigationStarting,
  onBeginDrag,
  onMoveDrag,
  onEndDrag,
  onToggleDetails,
  onAddStop,
  onClose,
  onModeChange,
  onLocateUser,
  onRefetchLocation,
  onChangeOrigin,
  onRetry,
  onStartNavigation,
  onEndNavigation,
}: DirectionsSheetProps) {
  const navigationPending = navigationStarting && !navigationStarted;

  return (
    <section
      className={`directions-sheet${routeDetailsOpen ? " directions-expanded" : ""}${isDragging ? " route-sheet-dragging" : ""}${navigationStarted ? " navigation-active" : ""}${navigationPending ? " navigation-starting" : ""}`}
      aria-label="Route directions"
      style={sheetHeight === null ? undefined : { height: `${sheetHeight}px` }}
    >
      <button
        className="directions-sheet-handle"
        aria-label={routeDetailsOpen ? "Collapse route details" : "Expand route details"}
        aria-expanded={routeDetailsOpen}
        onPointerDown={onBeginDrag}
        onPointerMove={onMoveDrag}
        onPointerUp={onEndDrag}
        onPointerCancel={onEndDrag}
        onClick={onToggleDetails}
      >
        <span />
      </button>
      <header className="directions-sheet-header">
        <div>
          <h2>{routeChoices.find((choice) => choice.id === routeMode)?.label}</h2>
          <p>
            {routeStops.length > 1
              ? `${routeStops.length - 1} stop${routeStops.length > 2 ? "s" : ""} via ${routeStops
                  .slice(0, -1)
                  .map((stop) => stop.name)
                  .join(", ")} · ${route.name}`
              : route.name}
          </p>
        </div>
        <button onClick={onAddStop} aria-label="Add a stop" title="Add a stop">
          <Icon name="addCircle" size={25} />
        </button>
        <button onClick={onClose} aria-label="Close directions" title="Close directions">
          <Icon name="close" size={25} />
        </button>
      </header>
      <div className="route-mode-tabs" aria-label="Route travel mode">
        {routeChoices.map((choice) => (
          <button
            key={choice.id}
            className={routeMode === choice.id ? "mode-selected" : ""}
            disabled={choice.disabled}
            title={choice.disabled ? "Transit routes are not available in this area yet." : choice.label}
            onClick={() => {
              if (choice.id !== "transit") onModeChange(choice.id);
            }}
          >
            <Icon name={choice.icon} size={22} />
            <span>{choice.label}</span>
          </button>
        ))}
      </div>
      <div className="route-origin-note">
        <span>
          From <strong>{routeOriginLabel}</strong>
        </span>
        <div className="route-origin-actions">
          {!routeOriginIsUser && (
            <button type="button" onClick={onLocateUser}>
              Use my location
            </button>
          )}
          <button type="button" onClick={onChangeOrigin}>
            Change
          </button>
        </div>
      </div>
      {(locationAccuracyWarning || locationError) && (
        <div
          className={`route-accuracy-warning${locationError ? " error" : ""}`}
          role={locationError ? "alert" : "status"}
        >
          <span>{locationAccuracyWarning ?? locationError}</span>
          <button
            type="button"
            className="location-refetch-button"
            onClick={onRefetchLocation}
            disabled={isLocating}
          >
            {isLocating ? "Refetching…" : "Refetch"}
          </button>
        </div>
      )}
      {routeLoading && <div className="route-loading" role="status">Finding the best route…</div>}
      {routeError && (
        <div className="route-error" role="alert">
          <span>{routeError}</span>
          <button onClick={onRetry}>Try again</button>
        </div>
      )}
      {navigationError && (
        <p className="navigation-error" role="alert">{navigationError}</p>
      )}
      {routePlan && (
        <>
          {!navigationStarted && (
            <div className="route-summary">
              <strong>{formatRouteDuration(routePlan.durationSeconds)}</strong>
              <span>{formatRouteDistance(routePlan.distanceKm)}</span>
              <button onClick={onToggleDetails}>
                {routeDetailsOpen ? "Map" : "Steps"}
              </button>
            </div>
          )}
          {routeDetailsOpen && (
            <div className="route-steps">
              <p className="route-caution">
                {routeMode === "pedestrian"
                  ? "Walking directions can change with campus access and conditions. Follow local signs."
                  : "Route conditions can change. Follow local signs and traffic rules."}
              </p>
              <h3>Steps</h3>
              {routePlan.maneuvers.map((maneuver, index) => (
                <div
                  className={`route-step${navigationStarted && index === activeManeuverIndex ? " route-step-active" : ""}`}
                  key={`${index}-${maneuver.instruction}`}
                >
                  <span className="route-step-icon">
                    <Icon name={index === routePlan.maneuvers.length - 1 ? "place" : "turn"} size={22} />
                  </span>
                  <div>
                    <strong>{maneuver.instruction}</strong>
                    {maneuver.length > 0 && <small>{formatRouteDistance(maneuver.length)}</small>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!navigationStarted && (
            <p className="route-provider-note">
              Route calculated by Valhalla using OpenStreetMap data. Your selected route endpoints are sent to the routing service.
            </p>
          )}
        </>
      )}
      {navigationStarted ? (
        <div className="navigation-bottom-summary">
          <button
            className="navigation-end-button"
            onClick={onEndNavigation}
            aria-label="End navigation"
          >
            <Icon name="close" size={30} />
          </button>
          <div>
            <strong>
              {routePlan
                ? formatRouteDuration(remainingDurationSeconds)
                : navigationStarting || routeLoading
                  ? "Starting…"
                  : "Navigation"}
            </strong>
            {routePlan && <span>{formatRouteDistance(remainingDistanceKm)}</span>}
            <small>
              {navigationStarting
                ? "Getting your location…"
                : routeLoading
                  ? "Updating the route…"
                  : `To ${route.name}`}
            </small>
          </div>
          <button
            className="navigation-steps-button"
            onClick={onToggleDetails}
            aria-label={routeDetailsOpen ? "Hide route steps" : "Show route steps"}
            aria-expanded={routeDetailsOpen}
          >
            <Icon name={routeDetailsOpen ? "map" : "turn"} size={28} />
          </button>
        </div>
      ) : routePlan ? (
        <div className="route-actions">
          <button
            className="route-start-button"
            onClick={onStartNavigation}
            disabled={navigationStarting}
          >
            <Icon name="near" size={22} />
            {navigationStarting ? "Locating…" : "Start"}
          </button>
          <button
            className="route-live-button"
            onClick={onStartNavigation}
            disabled={navigationStarting}
          >
            <Icon name="accessibility" size={22} />Live View
          </button>
          <button className="route-add-stop-button" onClick={onAddStop}>
            <Icon name="addCircle" size={22} />Add stops
          </button>
        </div>
      ) : null}
    </section>
  );
}
