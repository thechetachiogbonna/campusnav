"use client";

import CampusMap, {
  type CampusMapDestination,
  type UserMapLocation,
} from "@/components/campus-map";
import Icon from "@/components/icon";
import { categories, type Destination } from "@/lib/campus-data";
import type { CampusRoute, RouteMode } from "@/lib/campus-routing";
import { formatRouteDistance } from "@/lib/route-formatters";

function getManeuverIcon(instruction: string, routeMode: RouteMode) {
  const normalized = instruction.toLowerCase();
  if (/u.?turn/.test(normalized)) return "uTurnLeft";
  if (/\bleft\b/.test(normalized)) return "turnLeft";
  if (/\bright\b/.test(normalized)) return "turnRight";
  if (/arriv|destination/.test(normalized)) return "place";
  if (routeMode === "pedestrian") return "walk";
  if (routeMode === "bicycle") return "bicycle";
  return "car";
}

type CampusMapPanelProps = {
  center: [number, number];
  destinations: Destination[];
  destinationsError: string | null;
  onSelect: (destination: CampusMapDestination) => void;
  onMapClick: (coordinates: [number, number]) => void;
  onMapInteraction: () => void;
  onMapCenterChange: (center: [number, number]) => void;
  onMapZoomChange: (zoom: number) => void;
  routeCoordinates: [number, number][] | null;
  routeOriginCoordinates?: [number, number] | null;
  fitRouteBounds: boolean;
  selectingDestination: boolean;
  satellite: boolean;
  onToggleSatellite: () => void;
  userLocation: UserMapLocation | null;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  locationError: string | null;
  locationAccuracyWarning: string | null;
  isLocating: boolean;
  followUserLocation: boolean;
  onLocateUser: () => void;
  onRefetchLocation: () => void;
  onOpenDirections: () => void;
  onOpenSearch: () => void;
  onSelectCategory: (categoryId: string, label: string) => void;
  selectedCategoryId: string | null;
  query: string;
  navigationStarted: boolean;
  routePlan: CampusRoute | null;
  activeManeuverIndex: number;
  distanceToNextManeuverMeters: number | null;
  routeMode: RouteMode;
  routeName: string | null;
  navigationVoiceEnabled: boolean;
  onToggleNavigationVoice: () => void;
};

export default function CampusMapPanel({
  center,
  destinations,
  destinationsError,
  onSelect,
  onMapClick,
  onMapInteraction,
  onMapCenterChange,
  onMapZoomChange,
  routeCoordinates,
  routeOriginCoordinates = null,
  fitRouteBounds,
  selectingDestination,
  satellite,
  onToggleSatellite,
  userLocation,
  zoom,
  onZoomChange,
  locationError,
  locationAccuracyWarning,
  isLocating,
  followUserLocation,
  onLocateUser,
  onRefetchLocation,
  onOpenDirections,
  onOpenSearch,
  onSelectCategory,
  selectedCategoryId,
  query,
  navigationStarted,
  routePlan,
  activeManeuverIndex,
  distanceToNextManeuverMeters,
  routeMode,
  routeName,
  navigationVoiceEnabled,
  onToggleNavigationVoice,
}: CampusMapPanelProps) {
  const currentManeuver = routePlan?.maneuvers[activeManeuverIndex];
  const nextManeuver = routePlan?.maneuvers[activeManeuverIndex + 1];
  const currentInstruction =
    currentManeuver?.instruction ?? "Finding your route…";
  const distanceToNextLabel =
    distanceToNextManeuverMeters === null
      ? "Waiting for GPS"
      : distanceToNextManeuverMeters <= 15
        ? "Turn now"
        : `${formatRouteDistance(distanceToNextManeuverMeters / 1000)} to next turn`;

  return (
    <section className="map-region" aria-label="Campus map">
      <CampusMap
        center={center}
        destinations={destinations}
        onSelect={onSelect}
        onMapClick={onMapClick}
        onMapInteraction={onMapInteraction}
        onMapCenterChange={onMapCenterChange}
        onMapZoomChange={onMapZoomChange}
        routeCoordinates={routeCoordinates}
        routeOriginCoordinates={routeOriginCoordinates}
        fitRouteBounds={fitRouteBounds}
        selectingDestination={selectingDestination}
        satellite={satellite}
        userLocation={userLocation}
        zoom={zoom}
      />
      {(locationError || locationAccuracyWarning || isLocating || destinationsError) && (
        <div
          className={`location-feedback${locationAccuracyWarning ? " location-feedback-warning" : ""}`}
          role={destinationsError || locationError ? "alert" : "status"}
        >
          <span>
            {isLocating
              ? "Finding your location…"
              : locationAccuracyWarning ?? locationError ?? destinationsError}
          </span>
          {!isLocating && (locationAccuracyWarning || locationError) && (
            <button
              type="button"
              className="location-refetch-button"
              onClick={onRefetchLocation}
              disabled={isLocating}
            >
              Refetch location
            </button>
          )}
        </div>
      )}
      <div className="map-tools">
        <div className="search-bar">
          <span className="search-icon"><Icon name="place" size={32} /></span>
          <input
            aria-label="Search campus destinations"
            placeholder="Search here"
            value={query}
            readOnly
            onClick={onOpenSearch}
            onFocus={onOpenSearch}
          />
          <button type="button" className="mic-button" aria-label="Voice search">
            <Icon name="mic" size={26} />
          </button>
        </div>
        <div className="category-row" role="group" aria-label="Place categories">
          <button
            className="category-chip"
            type="button"
            aria-pressed={selectedCategoryId === "nearby"}
            aria-label="Nearby places: shares an approximate location with the OpenStreetMap Overpass service"
            title="Find nearby places using your approximate location and OpenStreetMap"
            onClick={() => onSelectCategory("nearby", "Nearby places")}
          >
            <Icon name="near" size={20} /> Nearby
          </button>
          {categories.map((category) => (
            <button
              className="category-chip"
              type="button"
              aria-pressed={selectedCategoryId === category.id}
              key={category.id}
              onClick={() => onSelectCategory(category.id, category.label)}
            >
              <Icon name={category.icon} size={20} />
              {category.label}
            </button>
          ))}
        </div>
      </div>

      <div className="map-controls map-controls-top">
        <button
          className={satellite ? "control-active" : ""}
          onClick={onToggleSatellite}
          aria-label={satellite ? "Switch to street map" : "Switch to satellite view"}
        >
          <Icon name="layers" size={27} />
        </button>
        <div className="zoom-control">
          <button
            aria-label="Zoom in"
            onClick={() => onZoomChange(Math.min(19, zoom + 1))}
          >
            <Icon name="plus" size={25} />
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => onZoomChange(Math.max(14, zoom - 1))}
          >
            <Icon name="minus" size={25} />
          </button>
        </div>
      </div>
      <div className="map-controls map-controls-bottom">
        <button
          aria-label={isLocating ? "Finding your location" : "Find my location"}
          aria-pressed={followUserLocation && Boolean(userLocation)}
          className={followUserLocation && userLocation ? "control-active" : ""}
          title="Find and follow my location"
          disabled={isLocating}
          onClick={onLocateUser}
        >
          <Icon name="near" size={30} />
        </button>
        <button aria-label="Plan a route" onClick={onOpenDirections}>
          <Icon name="turn" size={27} />
        </button>
      </div>

      {navigationStarted && (
        <div className="navigation-guidance" role="status" aria-live="polite">
          <div className="navigation-guidance-current">
            <div className="navigation-guidance-icon">
              <Icon
                name={getManeuverIcon(currentInstruction, routeMode)}
                size={38}
              />
            </div>
            <div className="navigation-guidance-copy">
              <span>{nextManeuver ? distanceToNextLabel : routeName}</span>
              <strong>{currentInstruction}</strong>
            </div>
            <button
              className="navigation-voice-button"
              onClick={onToggleNavigationVoice}
              aria-label={navigationVoiceEnabled ? "Mute voice directions" : "Enable voice directions"}
              aria-pressed={navigationVoiceEnabled}
            >
              <Icon name={navigationVoiceEnabled ? "volumeUp" : "volumeOff"} size={27} />
            </button>
          </div>
          {nextManeuver && (
            <div className="navigation-guidance-next">
              <span>Then</span>
              <Icon
                name={getManeuverIcon(nextManeuver.instruction, routeMode)}
                size={26}
              />
              <strong>{nextManeuver.instruction}</strong>
            </div>
          )}
          {routeName && !routePlan && (
            <span className="navigation-guidance-destination">
              Updating directions to {routeName}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
