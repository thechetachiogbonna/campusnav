"use client";

import { useEffect, useRef, useState } from "react";
import type {
  LayerGroup,
  Map as LeafletMap,
  Marker as LeafletMarker,
  TileLayer,
} from "leaflet";

export type CampusMapDestination = {
  id: string;
  name: string;
  label: string;
  coordinates: [number, number];
  markerType?: "survey";
};

export type UserMapLocation = {
  coordinates: [number, number];
  accuracy: number;
  heading?: number | null;
};

export const ESUT_CAMPUS_CENTER: [number, number] = [6.3052396, 7.5361345];
export const INITIAL_CAMPUS_ZOOM = 18;
const PLACE_LABEL_MIN_ZOOM = 18;

function getMarkerIcon(name: string): { glyph: string; variant?: string } {
  const placeName = name.toLowerCase();
  if (/library|book ?shop/.test(placeName)) return { glyph: "menu_book" };
  if (/hostel|hall [abc]/.test(placeName)) {
    return { glyph: "hotel", variant: "campus-marker--lodging" };
  }
  if (/football|basketball|field|court|park/.test(placeName)) {
    return { glyph: "sports_soccer" };
  }
  if (/bank/.test(placeName)) return { glyph: "account_balance" };
  if (/ict|computer|innovation/.test(placeName)) return { glyph: "devices" };
  if (/engineering|architecture/.test(placeName)) {
    return { glyph: "engineering" };
  }
  if (/auditorium/.test(placeName)) return { glyph: "theater_comedy" };
  return { glyph: "school" };
}

type CampusMapProps = {
  center: [number, number];
  destinations: CampusMapDestination[];
  onSelect: (destination: CampusMapDestination) => void;
  onMapClick?: (coordinates: [number, number]) => void;
  onMapInteraction: () => void;
  onMapCenterChange: (center: [number, number]) => void;
  onMapZoomChange: (zoom: number) => void;
  routeCoordinates: [number, number][] | null;
  routeOriginCoordinates?: [number, number] | null;
  fitRouteBounds: boolean;
  selectingDestination: boolean;
  satellite: boolean;
  userLocation: UserMapLocation | null;
  zoom: number;
};

const STREET_TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const FALLBACK_STREET_TILES =
  "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const SATELLITE_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const OPENSTREETMAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
const CARTO_ATTRIBUTION =
  `${OPENSTREETMAP_ATTRIBUTION} &copy; <a href="https://carto.com/attributions">CARTO</a>`;

export default function CampusMap({
  center,
  destinations,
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
  userLocation,
  zoom,
}: CampusMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const routeLayerRef = useRef<LayerGroup | null>(null);
  const locationLayerRef = useRef<LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  const onMapClickRef = useRef(onMapClick);
  const onMapInteractionRef = useRef(onMapInteraction);
  const onMapCenterChangeRef = useRef(onMapCenterChange);
  const onMapZoomChangeRef = useRef(onMapZoomChange);
  const fitRouteBoundsRef = useRef(fitRouteBounds);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onMapInteractionRef.current = onMapInteraction;
  }, [onMapInteraction]);

  useEffect(() => {
    onMapCenterChangeRef.current = onMapCenterChange;
  }, [onMapCenterChange]);

  useEffect(() => {
    onMapZoomChangeRef.current = onMapZoomChange;
  }, [onMapZoomChange]);

  useEffect(() => {
    fitRouteBoundsRef.current = fitRouteBounds;
  }, [fitRouteBounds]);

  useEffect(() => {
    let cancelled = false;

    void import("leaflet")
      .then(async (leafletModule) => {
        const leaflet = (leafletModule as { default?: typeof import("leaflet") })
          .default ?? leafletModule;
        // leaflet-rotate patches the global L instance, so expose it before loading the plugin.
        (globalThis as { L?: typeof import("leaflet") }).L = leaflet;
        await import("leaflet-rotate");
        if (cancelled || !containerRef.current) return;

        leafletRef.current = leaflet;
        const map = leaflet
          .map(containerRef.current, {
            zoomControl: false,
            zoomSnap: 0.25,
            attributionControl: true,
            rotate: true,
            touchRotate: true,
            shiftKeyRotate: true,
            bearing: 0,
            rotateControl: {
              closeOnZeroBearing: true,
              position: "bottomleft",
            },
          } as import("leaflet").MapOptions)
          .setView(ESUT_CAMPUS_CENTER, INITIAL_CAMPUS_ZOOM);

        mapRef.current = map;
        map.on("moveend", () => {
          const currentCenter = map.getCenter();
          onMapCenterChangeRef.current([currentCenter.lat, currentCenter.lng]);
        });
        map.on("zoomend", () =>
          onMapZoomChangeRef.current(map.getZoom()),
        );
        map.on("dragstart", () => onMapInteractionRef.current());
        map.on("click", (event) => {
          onMapClickRef.current?.([event.latlng.lat, event.latlng.lng]);
        });

        setMapReady(true);
      })
      .catch((error: unknown) => {
        console.error("Failed to initialize the Leaflet campus map.", error);
        setMapError("The campus map could not be loaded. Check your connection.");
      });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayerRef.current = null;
      locationLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const leaflet = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !leaflet || !map) return;

    const destinationLayer = leaflet.layerGroup().addTo(map);
    const placeMarkers: { marker: LeafletMarker; name: string }[] = [];
    destinations.forEach((destination) => {
      const markerContent = document.createElement("span");
      const markerIcon = getMarkerIcon(destination.name);
      markerContent.className = `campus-marker ${destination.markerType === "survey" ? "campus-marker--survey" : markerIcon.variant ?? ""}`.trim();
      const markerGlyph = document.createElement("span");
      markerGlyph.className = "material-symbols-rounded campus-marker-glyph";
      markerGlyph.textContent = markerIcon.glyph;
      markerContent.append(markerGlyph);

      const icon = leaflet.divIcon({
        className: "campus-marker-host",
        html: markerContent.outerHTML,
        iconSize: [36, 42],
        iconAnchor: [18, 40],
      });
      const marker = leaflet
        .marker(destination.coordinates, { icon, title: destination.name, alt: destination.name })
        .addTo(destinationLayer);
      marker.getElement()?.setAttribute("aria-label", destination.name);

      marker.bindTooltip(destination.name, {
        permanent: false,
        direction: "right",
        offset: [18, -22],
        className: "campus-place-label",
      });
      const popupContent = document.createElement("strong");
      popupContent.textContent = destination.name;
      marker.bindPopup(popupContent, {
        closeButton: false,
      });
      marker.on("click", () => {
        onSelectRef.current(destination);
        marker.openPopup();
      });
      placeMarkers.push({ marker, name: destination.name });
    });

    const updatePlaceLabels = () => {
      const mapSize = map.getSize();
      const mapBounds = containerRef.current?.getBoundingClientRect();
      const markers = placeMarkers.map(({ marker, name }) => ({
        marker,
        name,
        point: map.latLngToContainerPoint(marker.getLatLng()),
      }));
      const overlays = mapBounds
        ? Array.from(
            document.querySelectorAll<HTMLElement>(
              ".map-tools, .map-controls, .destination-sheet, .bottom-nav, .navigation-guidance",
            ),
          )
            .filter((element) => element.getClientRects().length > 0)
            .map((element) => {
              const bounds = element.getBoundingClientRect();
              return {
                left: bounds.left - mapBounds.left,
                right: bounds.right - mapBounds.left,
                top: bounds.top - mapBounds.top,
                bottom: bounds.bottom - mapBounds.top,
              };
            })
        : [];
      const placedLabels: {
        left: number;
        right: number;
        top: number;
        bottom: number;
      }[] = [];
      const visibleLabels = new Map<LeafletMarker, "left" | "right">();

      if (map.getZoom() >= PLACE_LABEL_MIN_ZOOM) {
        const candidates = markers
          .filter(
            ({ name, point }) =>
              !/^survey point \d+$/i.test(name) &&
              point.x > -40 &&
              point.x < mapSize.x + 40 &&
              point.y > -48 &&
              point.y < mapSize.y + 48,
          )
          .sort(
            (first, second) =>
              first.name.length - second.name.length ||
              first.name.localeCompare(second.name),
          );

        for (const candidate of candidates) {
          const labelWidth = Math.min(
            180,
            Math.max(72, candidate.name.length * 6.5),
          );
          const labelHeight =
            Math.ceil((candidate.name.length * 6.5) / labelWidth) * 14;
          const directions: ("left" | "right")[] =
            candidate.point.x < mapSize.x * 0.62
              ? ["right", "left"]
              : ["left", "right"];

          for (const direction of directions) {
            const left =
              direction === "right"
                ? candidate.point.x + 18
                : candidate.point.x - 18 - labelWidth;
            const top = candidate.point.y - 22 - labelHeight / 2;
            const right = left + labelWidth;
            const bottom = top + labelHeight;

            if (
              left < 8 ||
              right > mapSize.x - 8 ||
              top < 8 ||
              bottom > mapSize.y - 8
            ) {
              continue;
            }

            const overlapsMarker = markers.some(
              ({ marker, point }) =>
                marker !== candidate.marker &&
                left < point.x + 22 &&
                right > point.x - 22 &&
                top < point.y - 2 &&
                bottom > point.y - 44,
            );
            const overlapsLabel = placedLabels.some(
              (label) =>
                left < label.right + 8 &&
                right > label.left - 8 &&
                top < label.bottom + 8 &&
                bottom > label.top - 8,
            );
            const overlapsOverlay = overlays.some(
              (overlay) =>
                left < overlay.right + 4 &&
                right > overlay.left - 4 &&
                top < overlay.bottom + 4 &&
                bottom > overlay.top - 4,
            );

            if (overlapsMarker || overlapsLabel || overlapsOverlay) continue;

            visibleLabels.set(candidate.marker, direction);
            placedLabels.push({ left, right, top, bottom });
            break;
          }
        }
      }

      for (const { marker } of placeMarkers) {
        const tooltip = marker.getTooltip();
        if (!tooltip) continue;

        const direction = visibleLabels.get(marker);
        marker.closeTooltip();
        tooltip.options.permanent = direction !== undefined;
        if (!direction) continue;

        tooltip.options.direction = direction;
        tooltip.options.offset =
          direction === "right" ? [18, -22] : [-18, -22];
        marker.openTooltip();
      }
    };

    map.on("moveend zoomend", updatePlaceLabels);
    updatePlaceLabels();

    return () => {
      map.off("moveend zoomend", updatePlaceLabels);
      if (map.hasLayer(destinationLayer)) destinationLayer.remove();
    };
  }, [destinations, mapReady]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    mapRef.current.setView(center, zoom, { animate: true });
  }, [center, mapReady, zoom]);

  useEffect(() => {
    const leaflet = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !leaflet || !map) return;

    tileLayerRef.current?.remove();
    const tileLayer = leaflet.tileLayer(
      satellite ? SATELLITE_TILES : STREET_TILES,
      {
        maxZoom: 19,
        zIndex: 200,
        attribution: satellite
          ? 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
          : OPENSTREETMAP_ATTRIBUTION,
      },
    );
    const fallbackTileLayer = leaflet.tileLayer(
      satellite ? STREET_TILES : FALLBACK_STREET_TILES,
      {
        maxZoom: 19,
        zIndex: 190,
        attribution: satellite
          ? OPENSTREETMAP_ATTRIBUTION
          : CARTO_ATTRIBUTION,
      },
    );
    let fallbackAdded = false;
    let fallbackHasLoadedTiles = false;
    let fallbackTileErrors = 0;
    let fallbackErrorTimer: number | null = null;

    tileLayer.on("tileerror", () => {
      if (fallbackAdded) return;
      fallbackAdded = true;
      fallbackTileLayer.addTo(map);
    });
    tileLayer.on("load", () => {
      if (!fallbackAdded) setMapError(null);
    });
    fallbackTileLayer.on("tileload", () => {
      fallbackHasLoadedTiles = true;
      setMapError(
        satellite
          ? "Satellite imagery is unavailable; showing the street map."
          : null,
      );
    });
    fallbackTileLayer.on("tileerror", () => {
      fallbackTileErrors += 1;
      if (fallbackErrorTimer !== null) {
        window.clearTimeout(fallbackErrorTimer);
      }
      fallbackErrorTimer = window.setTimeout(() => {
        if (!fallbackHasLoadedTiles && fallbackTileErrors > 0) {
          setMapError("Map tiles could not be loaded. Check your connection.");
        }
      }, 2500);
    });
    tileLayerRef.current = tileLayer.addTo(map);

    return () => {
      tileLayer.remove();
      fallbackTileLayer.remove();
      if (fallbackErrorTimer !== null) {
        window.clearTimeout(fallbackErrorTimer);
      }
      if (tileLayerRef.current === tileLayer) tileLayerRef.current = null;
    };
  }, [mapReady, satellite]);

  useEffect(() => {
    const leaflet = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !leaflet || !map || !routeCoordinates) return;

    routeLayerRef.current?.remove();
    const routeLine = leaflet.polyline(routeCoordinates, {
      color: "#1769e0",
      weight: 7,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    });
    const routeDestinationIcon = leaflet.divIcon({
      className: "route-destination-host",
      html: '<span class="route-destination-marker"><span></span></span>',
      iconSize: [36, 44],
      iconAnchor: [18, 42],
    });
    const routeMarkers = [
      routeLine,
      leaflet.marker(routeCoordinates[routeCoordinates.length - 1], {
        icon: routeDestinationIcon,
        interactive: false,
      }),
    ];
    if (routeOriginCoordinates) {
      const routeOriginIcon = leaflet.divIcon({
        className: "route-origin-host",
        html: '<span class="route-origin-marker"></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      routeMarkers.push(
        leaflet.marker(routeOriginCoordinates, {
          icon: routeOriginIcon,
          interactive: false,
        }),
      );
    }
    const routeLayer = leaflet.layerGroup(routeMarkers).addTo(map);

    routeLayerRef.current = routeLayer;
    if (fitRouteBoundsRef.current) {
      map.setView(routeLine.getBounds().getCenter(), map.getZoom(), {
        animate: true,
      });
    }
    return () => {
      routeLayer.remove();
      if (routeLayerRef.current === routeLayer) routeLayerRef.current = null;
    };
  }, [mapReady, routeCoordinates, routeOriginCoordinates]);

  useEffect(() => {
    const leaflet = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !leaflet || !map) return;

    locationLayerRef.current?.remove();
    locationLayerRef.current = null;
    if (!userLocation) return;

    const locationLayer = leaflet.layerGroup().addTo(map);
    leaflet
      .circle(userLocation.coordinates, {
        radius: Math.max(userLocation.accuracy, 20),
        color: "#2563eb",
        weight: 1,
        fillColor: "#3b82f6",
        fillOpacity: 0.14,
      })
      .addTo(locationLayer);
    const heading = userLocation.heading;
    const hasHeading = typeof heading === "number" && Number.isFinite(heading);
    const locationIcon = leaflet.divIcon({
      className: "user-location-host",
      html: hasHeading
        ? '<span class="user-location-arrow" role="img" aria-label="Your location and direction of travel"><span></span></span>'
        : '<span class="user-location-dot" role="img" aria-label="Your location"></span>',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    // leaflet-rotate adds the map bearing to `rotation` (radians) so the arrow
    // keeps pointing at the true compass heading while the map is rotated.
    leaflet
      .marker(userLocation.coordinates, {
        icon: locationIcon,
        interactive: false,
        keyboard: false,
        rotation: hasHeading ? (heading * Math.PI) / 180 : 0,
        rotateWithView: hasHeading,
      })
      .addTo(locationLayer);

    locationLayerRef.current = locationLayer;
    return () => {
      locationLayer.remove();
      if (locationLayerRef.current === locationLayer) {
        locationLayerRef.current = null;
      }
    };
  }, [mapReady, userLocation]);

  return (
    <>
      <div
        ref={containerRef}
        className="map-canvas leaflet-map"
        role="application"
        aria-label="Interactive ESUT campus map"
      />
      {selectingDestination && (
        <div className="map-pick-marker" aria-hidden="true">
          <span />
        </div>
      )}
      {mapError && <div className="map-load-error" role="status">{mapError}</div>}
    </>
  );
}
