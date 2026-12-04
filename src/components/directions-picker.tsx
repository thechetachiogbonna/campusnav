"use client";

import Icon from "@/components/icon";
import {
  routeChoices,
  type Destination,
} from "@/lib/campus-data";
import type { RouteMode } from "@/lib/campus-routing";

type DirectionsPickerProps = {
  choosingMapDestination: boolean;
  addingRouteStop: boolean;
  routeOriginIsUser: boolean;
  locationError: string | null;
  routeError: string | null;
  routeMode: RouteMode;
  destinationSearch: string;
  routeDestinationOptions: Destination[];
  mapPickCenter: [number, number];
  onClose: () => void;
  onLocateUser: () => void;
  onSearchChange: (value: string) => void;
  onModeChange: (mode: RouteMode) => void;
  onChooseOnMap: () => void;
  onBackToSearch: () => void;
  onConfirmMapDestination: () => void;
  onSelectDestination: (destination: Destination) => void;
};

export default function DirectionsPicker({
  choosingMapDestination,
  addingRouteStop,
  routeOriginIsUser,
  locationError,
  routeError,
  routeMode,
  destinationSearch,
  routeDestinationOptions,
  mapPickCenter,
  onClose,
  onLocateUser,
  onSearchChange,
  onModeChange,
  onChooseOnMap,
  onBackToSearch,
  onConfirmMapDestination,
  onSelectDestination,
}: DirectionsPickerProps) {
  return (
    <section
      className={`directions-picker${choosingMapDestination ? " map-picker" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={choosingMapDestination ? "Choose destination on map" : "Choose route destination"}
    >
      {!choosingMapDestination ? (
        <>
          <header className="directions-picker-header">
            <button onClick={onClose} aria-label="Back to map">
              <Icon name="back" size={27} />
            </button>
            <h1>{addingRouteStop ? "Add a stop" : "Choose destination"}</h1>
          </header>
          <div className="directions-fields">
            <div className="directions-field origin-field">
              <span className="origin-dot" />
              <div>
                <small>From</small>
                <strong>{routeOriginIsUser ? "Your location" : "ESUT campus center"}</strong>
              </div>
              <button onClick={onLocateUser} aria-label="Use my current location">
                <Icon name="near" size={25} />
              </button>
            </div>
            <label className="directions-field destination-field">
              <Icon name="place" size={25} />
              <input
                aria-label="Choose destination"
                placeholder="Choose destination"
                value={destinationSearch}
                onChange={(event) => onSearchChange(event.target.value)}
              />
            </label>
            {locationError && <p className="directions-message" role="status">{locationError}</p>}
            {routeError && <p className="directions-message error" role="alert">{routeError}</p>}
          </div>

          <div className="directions-mode-picker" aria-label="Travel mode">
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
                <Icon name={choice.icon} size={24} />
                <span>{choice.label}</span>
              </button>
            ))}
          </div>

          <button className="choose-on-map" onClick={onChooseOnMap}>
            <span><Icon name="place" size={23} /></span>
            <strong>Choose on map</strong>
            <Icon name="turn" size={21} />
          </button>

          <div className="route-suggestions">
            <h2>{destinationSearch ? "Places" : "Surveyed places"}</h2>
            {routeDestinationOptions.map((destination) => (
              <button
                className="route-suggestion"
                key={destination.id}
                onClick={() => onSelectDestination(destination)}
              >
                <span className="suggestion-icon"><Icon name="history" size={23} /></span>
                <span className="suggestion-copy">
                  <strong>{destination.name}</strong>
                  <small>{destination.subtitle}</small>
                </span>
                <Icon name="turn" size={19} />
              </button>
            ))}
            {routeDestinationOptions.length === 0 && (
              <p className="no-route-suggestions">No campus places match that search.</p>
            )}
          </div>
          <p className="routing-disclosure">
            Route requests share your selected start and destination with Valhalla, an OpenStreetMap routing service.
          </p>
        </>
      ) : (
        <>
          <header className="map-pick-header">
            <button onClick={onBackToSearch} aria-label="Back to destination search">
              <Icon name="back" size={27} />
            </button>
            <div>
              <strong>Choose destination</strong>
              <span>Tap the map or pan it under the pin</span>
            </div>
            <button className="map-pick-confirm" onClick={onConfirmMapDestination}>OK</button>
          </header>
          <div className="map-pick-coordinates" aria-live="polite">
            {mapPickCenter[0].toFixed(4)}, {mapPickCenter[1].toFixed(4)}
          </div>
        </>
      )}
    </section>
  );
}
