"use client";

import CampusMap, {
  type CampusMapDestination,
  type UserMapLocation,
} from "@/components/campus-map";
import Icon from "@/components/icon";
import type { Destination } from "@/lib/campus-data";
import type { CampusRoute, RouteMode } from "@/lib/campus-routing";

type CampusMapPanelProps = {
  center: [number, number];
  destinations: Destination[];
  destinationsLoading: boolean;
  destinationsError: string | null;
  onSelect: (destination: CampusMapDestination) => void;
  onMapClick: (coordinates: [number, number]) => void;
  onMapInteraction: () => void;
  onMapCenterChange: (center: [number, number]) => void;
  onMapZoomChange: (zoom: number) => void;
  routeCoordinates: [number, number][] | null;
  fitRouteBounds: boolean;
  selectingDestination: boolean;
  satellite: boolean;
  onToggleSatellite: () => void;
  userLocation: UserMapLocation | null;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  locationError: string | null;
  isLocating: boolean;
  onLocateUser: () => void;
  onOpenDirections: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  navigationStarted: boolean;
  routePlan: CampusRoute | null;
  activeManeuverIndex: number;
  routeMode: RouteMode;
  routeName: string | null;
  onEndNavigation: () => void;
};

export default function CampusMapPanel({
  center,
  destinations,
  destinationsLoading,
  destinationsError,
  onSelect,
  onMapClick,
  onMapInteraction,
  onMapCenterChange,
  onMapZoomChange,
  routeCoordinates,
  fitRouteBounds,
  selectingDestination,
  satellite,
  onToggleSatellite,
  userLocation,
  zoom,
  onZoomChange,
  locationError,
  isLocating,
  onLocateUser,
  onOpenDirections,
  query,
  onQueryChange,
  navigationStarted,
  routePlan,
  activeManeuverIndex,
  routeMode,
  routeName,
  onEndNavigation,
}: CampusMapPanelProps) {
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
        fitRouteBounds={fitRouteBounds}
        selectingDestination={selectingDestination}
        satellite={satellite}
        userLocation={userLocation}
        zoom={zoom}
      />
      {(locationError || isLocating || destinationsError) && (
        <div className="location-feedback" role={destinationsError ? "alert" : "status"}>
          {isLocating
            ? "Finding your location…"
            : locationError ?? destinationsError}
        </div>
      )}
      <div className="map-tools">
        <label className="search-bar">
          <span className="search-icon"><Icon name="place" size={32} /></span>
          <input
            aria-label="Search campus destinations"
            placeholder="Search here"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          <button type="button" className="mic-button" aria-label="Voice search">
            <Icon name="mic" size={26} />
          </button>
          <button type="button" className="search-profile" aria-label="Open profile">
            <Icon name="person" size={25} />
          </button>
        </label>
        <div className="category-row" aria-label="Campus survey locations">
          <span className="category-chip active" role="status">
            <Icon name="place" size={25} />
            {destinationsLoading
              ? "Loading survey points…"
              : `${destinations.length} surveyed points`}
          </span>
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
          title="Find my location"
          disabled={isLocating}
          onClick={onLocateUser}
        >
          <Icon name="near" size={30} />
        </button>
        <button aria-label="Plan a route" onClick={onOpenDirections}>
          <Icon name="turn" size={27} />
        </button>
      </div>

      {navigationStarted && routePlan && routeName && (
        <div className="navigation-guidance" role="status">
          <div className="navigation-guidance-icon">
            <Icon
              name={
                routeMode === "pedestrian"
                  ? "walk"
                  : routeMode === "bicycle"
                    ? "bicycle"
                    : "car"
              }
              size={25}
            />
          </div>
          <div>
            <strong>
              {routePlan.maneuvers[activeManeuverIndex]?.instruction ??
                "Continue along the route."}
            </strong>
            <span>Live location is updating · {routeName}</span>
          </div>
          <button onClick={onEndNavigation} aria-label="End live directions">
            <Icon name="close" size={22} />
          </button>
        </div>
      )}
    </section>
  );
}
