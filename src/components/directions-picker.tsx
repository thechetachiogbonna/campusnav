"use client";

import { useEffect, useRef } from "react";
import Icon from "@/components/icon";
import {
  routeChoices,
  type Destination,
} from "@/lib/campus-data";
import type {
  DirectionsField,
  RouteMode,
  RouteOriginKind,
} from "@/lib/campus-routing";

type DirectionsPickerProps = {
  activeField: DirectionsField;
  choosingMapField: DirectionsField | null;
  addingRouteStop: boolean;
  editingRouteOrigin: boolean;
  currentDestinationName: string | null;
  routeOriginLabel: string;
  routeOriginKind: RouteOriginKind;
  hasUserLocation: boolean;
  isLocating: boolean;
  homeDestination: Destination | null;
  locationError: string | null;
  locationAccuracyWarning: string | null;
  routeError: string | null;
  routeMode: RouteMode;
  originSearch: string;
  destinationSearch: string;
  originDestinationOptions: Destination[];
  routeDestinationOptions: Destination[];
  mapPickCenter: [number, number];
  onClose: () => void;
  onChangeActiveField: (field: DirectionsField) => void;
  onSelectUserOrigin: () => void;
  onRefetchLocation: () => void;
  onSelectHomeOrigin: () => void;
  onSelectCampusCenterOrigin: () => void;
  onSelectOriginDestination: (destination: Destination) => void;
  onOriginSearchChange: (value: string) => void;
  onSearchChange: (value: string) => void;
  onModeChange: (mode: RouteMode) => void;
  onChooseOnMap: (field: DirectionsField) => void;
  onBackToSearch: () => void;
  onConfirmMapPoint: () => void;
  onSelectDestination: (destination: Destination) => void;
};

export default function DirectionsPicker({
  activeField,
  choosingMapField,
  addingRouteStop,
  editingRouteOrigin,
  currentDestinationName,
  routeOriginLabel,
  routeOriginKind,
  hasUserLocation,
  isLocating,
  homeDestination,
  locationError,
  locationAccuracyWarning,
  routeError,
  routeMode,
  originSearch,
  destinationSearch,
  originDestinationOptions,
  routeDestinationOptions,
  mapPickCenter,
  onClose,
  onChangeActiveField,
  onSelectUserOrigin,
  onRefetchLocation,
  onSelectHomeOrigin,
  onSelectCampusCenterOrigin,
  onSelectOriginDestination,
  onOriginSearchChange,
  onSearchChange,
  onModeChange,
  onChooseOnMap,
  onBackToSearch,
  onConfirmMapPoint,
  onSelectDestination,
}: DirectionsPickerProps) {
  const originInputRef = useRef<HTMLInputElement>(null);
  const destinationInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (choosingMapField !== null) return;
    if (activeField === "origin") {
      originInputRef.current?.focus();
    }
  }, [activeField, choosingMapField]);

  const choosingMap = choosingMapField !== null;
  const isOriginActive = activeField === "origin";
  const originTerm = originSearch.trim().toLowerCase();

  const matchesOriginQuery = (text: string) =>
    !originTerm || text.toLowerCase().includes(originTerm);

  const showUserLocationOption = matchesOriginQuery(
    "your location current gps my location",
  );
  const showHomeOption = matchesOriginQuery(
    `home ${homeDestination?.name ?? ""}`,
  );
  const showCampusCenterOption = matchesOriginQuery("esut campus center");
  const hasQuickOriginOptions =
    showUserLocationOption ||
    showHomeOption ||
    showCampusCenterOption;

  const headerTitle = isOriginActive
    ? "Choose starting point"
    : addingRouteStop
      ? "Add a stop"
      : "Choose destination";

  return (
    <section
      className={`directions-picker${choosingMap ? " map-picker" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={
        choosingMapField === "origin"
          ? "Choose starting point on map"
          : choosingMapField === "destination"
            ? "Choose destination on map"
            : isOriginActive
              ? "Choose starting point"
              : "Choose route destination"
      }
    >
      {!choosingMap ? (
        <>
          <header className="directions-picker-header">
            <button type="button" onClick={onClose} aria-label="Back to map">
              <Icon name="back" size={27} />
            </button>
            <h1>{headerTitle}</h1>
          </header>
          <div className="directions-fields">
            <div
              className={`directions-field origin-field${isOriginActive ? " directions-field-active" : ""}`}
            >
              <span className="origin-dot" />
              {isOriginActive ? (
                <div className="origin-input-wrap">
                  <small>From</small>
                  <input
                    ref={originInputRef}
                    aria-label="Choose starting point"
                    placeholder="Choose starting point"
                    value={originSearch}
                    onChange={(event) => onOriginSearchChange(event.target.value)}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  className="origin-select-button"
                  onClick={() => onChangeActiveField("origin")}
                  aria-label={`Starting point: ${routeOriginLabel}. Tap to change.`}
                >
                  <small>From</small>
                  <strong>{routeOriginLabel}</strong>
                </button>
              )}
              {isOriginActive && originSearch && (
                <button
                  type="button"
                  className="field-clear-button"
                  onClick={() => onOriginSearchChange("")}
                  aria-label="Clear starting point search"
                >
                  <Icon name="close" size={20} />
                </button>
              )}
              <button
                type="button"
                onClick={onSelectUserOrigin}
                aria-label="Use my current location"
                title="Use my current location"
              >
                <Icon name="near" size={25} />
              </button>
            </div>
            <label
              className={`directions-field destination-field${!isOriginActive ? " directions-field-active" : ""}`}
            >
              <Icon name="place" size={25} />
              <input
                ref={destinationInputRef}
                aria-label="Choose destination"
                placeholder={
                  editingRouteOrigin && currentDestinationName
                    ? currentDestinationName
                    : "Choose destination"
                }
                value={destinationSearch}
                onFocus={() => {
                  if (isOriginActive) onChangeActiveField("destination");
                }}
                onChange={(event) => {
                  if (isOriginActive) onChangeActiveField("destination");
                  onSearchChange(event.target.value);
                }}
              />
              {destinationSearch && (
                <button
                  type="button"
                  className="field-clear-button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear destination search"
                >
                  <Icon name="close" size={20} />
                </button>
              )}
            </label>
            {(locationAccuracyWarning || locationError) && (
              <div
                className={`directions-message${locationAccuracyWarning ? " warning" : ""}`}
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
            {routeError && (
              <p className="directions-message error" role="alert">
                {routeError}
              </p>
            )}
          </div>

          <div className="directions-mode-picker" aria-label="Travel mode">
            {routeChoices.map((choice) => (
              <button
                type="button"
                key={choice.id}
                className={routeMode === choice.id ? "mode-selected" : ""}
                disabled={choice.disabled}
                title={
                  choice.disabled
                    ? "Transit routes are not available in this area yet."
                    : choice.label
                }
                onClick={() => {
                  if (choice.id !== "transit") onModeChange(choice.id);
                }}
              >
                <Icon name={choice.icon} size={24} />
                <span>{choice.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="choose-on-map"
            onClick={() => onChooseOnMap(activeField)}
          >
            <span>
              <Icon name="place" size={23} />
            </span>
            <strong>Choose on map</strong>
            <Icon name="turn" size={21} />
          </button>

          {isOriginActive ? (
            <div className="route-suggestions">
              {hasQuickOriginOptions && (
                <>
                  <h2>Quick starting points</h2>
                  {showUserLocationOption && (
                    <button
                      type="button"
                      className={`route-suggestion${routeOriginKind === "user" ? " route-suggestion-selected" : ""}`}
                      onClick={onSelectUserOrigin}
                    >
                      <span className="suggestion-icon suggestion-icon-primary">
                        <Icon name="near" size={23} />
                      </span>
                      <span className="suggestion-copy">
                        <strong>Your location</strong>
                        <small>
                          {hasUserLocation
                            ? "Current GPS location"
                            : isLocating
                              ? "Finding your location…"
                              : "Use current GPS location"}
                        </small>
                      </span>
                      <Icon name="turn" size={19} />
                    </button>
                  )}
                  {showHomeOption && (
                    <button
                      type="button"
                      className={`route-suggestion${routeOriginKind === "home" ? " route-suggestion-selected" : ""}`}
                      onClick={onSelectHomeOrigin}
                    >
                      <span className="suggestion-icon">
                        <Icon name="home" size={23} />
                      </span>
                      <span className="suggestion-copy">
                        <strong>Home</strong>
                        <small>
                          {homeDestination
                            ? homeDestination.name === "Home"
                              ? "Saved on this device"
                              : homeDestination.name
                            : "Set home location"}
                        </small>
                      </span>
                      <Icon name="turn" size={19} />
                    </button>
                  )}
                  {showCampusCenterOption && (
                    <button
                      type="button"
                      className={`route-suggestion${routeOriginKind === "campus-center" ? " route-suggestion-selected" : ""}`}
                      onClick={onSelectCampusCenterOrigin}
                    >
                      <span className="suggestion-icon">
                        <Icon name="school" size={23} />
                      </span>
                      <span className="suggestion-copy">
                        <strong>ESUT campus center</strong>
                        <small>Default campus starting point</small>
                      </span>
                      <Icon name="turn" size={19} />
                    </button>
                  )}
                </>
              )}

              <h2>{originSearch ? "Places" : "Surveyed places"}</h2>
              {originDestinationOptions.map((destination) => (
                <button
                  type="button"
                  className="route-suggestion"
                  key={destination.id}
                  onClick={() => onSelectOriginDestination(destination)}
                >
                  <span className="suggestion-icon">
                    <Icon name="place" size={23} />
                  </span>
                  <span className="suggestion-copy">
                    <strong>{destination.name}</strong>
                    <small>{destination.subtitle}</small>
                  </span>
                  <Icon name="turn" size={19} />
                </button>
              ))}
              {originDestinationOptions.length === 0 && !hasQuickOriginOptions && (
                <p className="no-route-suggestions">
                  No starting places match that search.
                </p>
              )}
            </div>
          ) : (
            <div className="route-suggestions">
              <h2>{destinationSearch ? "Places" : "Surveyed places"}</h2>
              {routeDestinationOptions.map((destination) => (
                <button
                  type="button"
                  className="route-suggestion"
                  key={destination.id}
                  onClick={() => onSelectDestination(destination)}
                >
                  <span className="suggestion-icon">
                    <Icon name="history" size={23} />
                  </span>
                  <span className="suggestion-copy">
                    <strong>{destination.name}</strong>
                    <small>{destination.subtitle}</small>
                  </span>
                  <Icon name="turn" size={19} />
                </button>
              ))}
              {routeDestinationOptions.length === 0 && (
                <p className="no-route-suggestions">
                  No campus places match that search.
                </p>
              )}
            </div>
          )}
          <p className="routing-disclosure">
            Route requests share your selected start and destination with Valhalla, an OpenStreetMap routing service.
          </p>
        </>
      ) : (
        <>
          <header className="map-pick-header">
            <button
              type="button"
              onClick={onBackToSearch}
              aria-label={
                choosingMapField === "origin"
                  ? "Back to starting point search"
                  : "Back to destination search"
              }
            >
              <Icon name="back" size={27} />
            </button>
            <div>
              <strong>
                {choosingMapField === "origin"
                  ? "Choose starting point"
                  : "Choose destination"}
              </strong>
              <span>Tap the map or pan it under the pin</span>
            </div>
            <button
              type="button"
              className="map-pick-confirm"
              onClick={onConfirmMapPoint}
            >
              OK
            </button>
          </header>
          <div className="map-pick-coordinates" aria-live="polite">
            {mapPickCenter[0].toFixed(4)}, {mapPickCenter[1].toFixed(4)}
          </div>
        </>
      )}
    </section>
  );
}
