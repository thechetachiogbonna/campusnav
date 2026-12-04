"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import BottomNavigation from "@/components/bottom-navigation";
import CampusMapPanel from "@/components/campus-map-panel";
import DestinationDetailsModal from "@/components/destination-details-modal";
import DestinationSheet from "@/components/destination-sheet";
import DirectionsPicker from "@/components/directions-picker";
import DirectionsSheet from "@/components/directions-sheet";
import {
  ESUT_CAMPUS_CENTER,
  INITIAL_CAMPUS_ZOOM,
  type CampusMapDestination,
  type UserMapLocation,
} from "@/components/campus-map";
import {
  type Destination,
} from "@/lib/campus-data";
import {
  fetchCampusRoute,
  type CampusRoute,
  type RouteMode,
} from "@/lib/campus-routing";

function isDestination(value: unknown): value is Destination {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const destination = value as Record<string, unknown>;
  const coordinates = destination.coordinates;
  const isNullableNumber = (item: unknown) =>
    item === null || (typeof item === "number" && Number.isFinite(item));

  return (
    typeof destination.id === "string" &&
    typeof destination.name === "string" &&
    typeof destination.subtitle === "string" &&
    typeof destination.status === "string" &&
    typeof destination.category === "string" &&
    typeof destination.label === "string" &&
    Array.isArray(coordinates) &&
    coordinates.length === 2 &&
    coordinates.every(
      (coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate),
    ) &&
    (destination.pointNumber === null ||
      (typeof destination.pointNumber === "number" &&
        Number.isInteger(destination.pointNumber))) &&
    isNullableNumber(destination.accuracyMeters) &&
    isNullableNumber(destination.elevationMeters)
  );
}

function getApiError(body: unknown, fallback: string) {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return fallback;
}

function getDestinationCenter(destinations: Destination[]): [number, number] {
  const getMedian = (coordinates: number[]) => {
    const sorted = coordinates.sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  const latitudes = destinations.map((destination) => destination.coordinates[0]);
  const longitudes = destinations.map((destination) => destination.coordinates[1]);
  return [
    getMedian(latitudes),
    getMedian(longitudes),
  ];
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [destinationsLoading, setDestinationsLoading] = useState(true);
  const [destinationsError, setDestinationsError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [zoom, setZoom] = useState(INITIAL_CAMPUS_ZOOM);
  const [mapCenter, setMapCenter] = useState(ESUT_CAMPUS_CENTER);
  const [satellite, setSatellite] = useState(false);
  const [userLocation, setUserLocation] = useState<UserMapLocation | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [route, setRoute] = useState<Destination | null>(null);
  const [routeStops, setRouteStops] = useState<Destination[]>([]);
  const [routeOrigin, setRouteOrigin] = useState<[number, number]>(
    ESUT_CAMPUS_CENTER,
  );
  const [routeOriginIsUser, setRouteOriginIsUser] = useState(false);
  const [routeMode, setRouteMode] = useState<RouteMode>("pedestrian");
  const [routePlan, setRoutePlan] = useState<CampusRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeRetry, setRouteRetry] = useState(0);
  const [routeDetailsOpen, setRouteDetailsOpen] = useState(false);
  const [routeSheetHeight, setRouteSheetHeight] = useState<number | null>(null);
  const [isDraggingRouteSheet, setIsDraggingRouteSheet] = useState(false);
  const [navigationStarted, setNavigationStarted] = useState(false);
  const [followUserLocation, setFollowUserLocation] = useState(false);
  const [hasManuallyPannedMap, setHasManuallyPannedMap] = useState(false);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [choosingMapDestination, setChoosingMapDestination] = useState(false);
  const [addingRouteStop, setAddingRouteStop] = useState(false);
  const [destinationSearch, setDestinationSearch] = useState("");
  const [mapPickCenter, setMapPickCenter] =
    useState<[number, number]>(ESUT_CAMPUS_CENTER);
  const [details, setDetails] = useState<Destination | null>(null);
  const [activeTab, setActiveTab] = useState("Explore");
  const [sheetOpen, setSheetOpen] = useState(true);
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const sheetDrag = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
    currentHeight: number;
    maxHeight: number;
  } | null>(null);
  const sheetWasDragged = useRef(false);
  const routeSheetDrag = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
    currentHeight: number;
    maxHeight: number;
  } | null>(null);
  const routeSheetWasDragged = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDestinations() {
      try {
        const response = await fetch("/api/campus/destinations", {
          cache: "no-store",
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            getApiError(body, "Campus locations could not be loaded."),
          );
        }
        if (
          typeof body !== "object" ||
          body === null ||
          !("destinations" in body) ||
          !Array.isArray(body.destinations) ||
          !body.destinations.every(isDestination)
        ) {
          throw new Error("The campus locations response has an invalid format.");
        }
        if (!controller.signal.aborted) {
          setDestinations(body.destinations);
          if (body.destinations.length > 0) {
            const center = getDestinationCenter(body.destinations);
            setMapCenter(center);
            setMapPickCenter(center);
          }
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        setDestinationsError(
          error instanceof Error
            ? error.message
            : "Campus locations could not be loaded.",
        );
      } finally {
        if (!controller.signal.aborted) setDestinationsLoading(false);
      }
    }

    void loadDestinations();
    return () => controller.abort();
  }, []);

  const visibleDestinations = useMemo(() => {
    const term = query.trim().toLowerCase();
    return destinations.filter(
      (destination) =>
        !term ||
        `${destination.name} ${destination.subtitle}`.toLowerCase().includes(term),
    );
  }, [destinations, query]);

  const routeDestinationOptions = useMemo(() => {
    const term = destinationSearch.trim().toLowerCase();
    return destinations.filter(
      (destination) =>
        (!addingRouteStop ||
          !routeStops.some((stop) => stop.id === destination.id)) &&
        (!term ||
          `${destination.name} ${destination.subtitle}`
            .toLowerCase()
            .includes(term)),
    );
  }, [addingRouteStop, destinations, destinationSearch, routeStops]);

  const activeManeuverIndex = useMemo(() => {
    if (!routePlan || !userLocation || routePlan.maneuvers.length === 0) return 0;

    let nearestShapeIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    const [latitude, longitude] = userLocation.coordinates;
    for (let index = 0; index < routePlan.coordinates.length; index += 1) {
      const [pointLatitude, pointLongitude] = routePlan.coordinates[index];
      const northSouth = (pointLatitude - latitude) * 111_000;
      const eastWest =
        (pointLongitude - longitude) *
        111_000 *
        Math.cos((latitude * Math.PI) / 180);
      const distance = northSouth * northSouth + eastWest * eastWest;
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestShapeIndex = index;
      }
    }

    const upcomingManeuver = routePlan.maneuvers.findIndex(
      (maneuver) => maneuver.endShapeIndex >= nearestShapeIndex,
    );
    return upcomingManeuver < 0
      ? routePlan.maneuvers.length - 1
      : upcomingManeuver;
  }, [routePlan, userLocation]);

  useEffect(() => {
    if (!route || routeStops.length === 0) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      setRouteLoading(false);
      setRouteError("The route service took too long. Try again.");
      controller.abort();
    }, 15000);

    void fetchCampusRoute(
      [routeOrigin, ...routeStops.map((stop) => stop.coordinates)],
      routeMode,
      controller.signal,
    )
      .then(setRoutePlan)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Failed to calculate the campus route.", error);
        setRouteError(
          error instanceof Error
            ? error.message
            : "Unable to calculate this route.",
        );
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted) setRouteLoading(false);
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [route, routeMode, routeOrigin, routeRetry, routeStops]);

  useEffect(() => {
    if (!navigationStarted || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coordinates: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        setUserLocation({
          coordinates,
          accuracy: position.coords.accuracy,
        });
        if (followUserLocation) {
          setMapCenter(coordinates);
        }
        setNavigationError(null);
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "Location access was denied. Allow it to follow the route.",
          2: "Your live location is unavailable right now.",
          3: "Live location timed out. Keep the route open and try again.",
        };
        setNavigationError(
          messages[error.code] ?? "Live location could not be updated.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [followUserLocation, navigationStarted]);

  function chooseDestination(destination: CampusMapDestination) {
    setQuery(destination.name);
  }

  function changeRouteMode(mode: RouteMode) {
    if (mode === routeMode) return;
    setRouteMode(mode);
    if (route) {
      setRouteLoading(true);
      setRouteError(null);
      setRoutePlan(null);
    }
  }

  function locateUser() {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError("Location is not supported by this browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        setUserLocation({
          coordinates,
          accuracy: position.coords.accuracy,
        });
        setMapCenter(coordinates);
        if (navigationStarted) setFollowUserLocation(true);
        if (directionsOpen || route) {
          setRouteOrigin(coordinates);
          setRouteOriginIsUser(true);
          if (route) {
            setRouteLoading(true);
            setRoutePlan(null);
          }
        }
        setIsLocating(false);
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "Location access was denied. Allow it in your browser settings.",
          2: "Your location is unavailable right now.",
          3: "Location request timed out. Try again.",
        };
        setLocationError(messages[error.code] ?? "Unable to get your location.");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  function openDirections() {
    setDirectionsOpen(true);
    setChoosingMapDestination(false);
    setAddingRouteStop(false);
    setDestinationSearch("");
    setRoute(null);
    setRouteStops([]);
    setRoutePlan(null);
    setRouteLoading(false);
    setRouteError(null);
    setRouteDetailsOpen(false);
    setRouteSheetHeight(null);
    setIsDraggingRouteSheet(false);
    setNavigationStarted(false);
    setFollowUserLocation(false);
    setRouteOrigin(userLocation?.coordinates ?? ESUT_CAMPUS_CENTER);
    setRouteOriginIsUser(Boolean(userLocation));
  }

  function closeDirectionsPicker() {
    setDirectionsOpen(false);
    setChoosingMapDestination(false);
    setAddingRouteStop(false);
    if (!route) setSheetOpen(true);
  }

  function startRoute(destination: Destination) {
    let nextStops: Destination[];
    if (addingRouteStop && routeStops.length > 0) {
      if (routeStops.some((stop) => stop.id === destination.id)) {
        setRouteError("That destination is already on this route.");
        setDirectionsOpen(true);
        return;
      }

      const finalStop = routeStops[routeStops.length - 1];
      nextStops = [...routeStops.slice(0, -1), destination, finalStop];
    } else {
      nextStops = [destination];
    }

    const start = userLocation?.coordinates ?? routeOrigin;
    setRouteOrigin(start);
    setRouteOriginIsUser(Boolean(userLocation) || routeOriginIsUser);
    setRouteStops(nextStops);
    setRoute(nextStops[nextStops.length - 1]);
    setRouteLoading(true);
    setRouteError(null);
    setRoutePlan(null);
    setRouteDetailsOpen(false);
    setRouteSheetHeight(null);
    setIsDraggingRouteSheet(false);
    setNavigationStarted(false);
    setFollowUserLocation(false);
    setHasManuallyPannedMap(false);
    setNavigationError(null);
    setDirectionsOpen(false);
    setChoosingMapDestination(false);
    setAddingRouteStop(false);
    setSheetOpen(false);
    setMapCenter(start);
  }

  function handleMapInteraction() {
    setHasManuallyPannedMap(true);
    if (navigationStarted) setFollowUserLocation(false);
  }

  function handleMapClick(coordinates: [number, number]) {
    if (!directionsOpen || !choosingMapDestination) return;
    setMapPickCenter(coordinates);
    setMapCenter(coordinates);
  }

  function handleMapDestinationSelect(destination: CampusMapDestination) {
    if (directionsOpen && choosingMapDestination) {
      const matchingDestination = destinations.find(
        (place) => place.id === destination.id,
      );
      if (matchingDestination) startRoute(matchingDestination);
      return;
    }
    chooseDestination(destination);
  }

  function chooseMapCenterAsDestination() {
    startRoute({
      id: `map-pin-${Date.now()}`,
      name: "Pinned destination",
      subtitle: "Selected on the map",
      status: "Map pin",
      category: "map",
      label: "Destination",
      coordinates: mapPickCenter,
      pointNumber: null,
      accuracyMeters: null,
      elevationMeters: null,
    });
  }

  function addRouteStop() {
    setAddingRouteStop(true);
    setDestinationSearch("");
    setRouteError(null);
    setDirectionsOpen(true);
    setChoosingMapDestination(false);
  }

  function closeRoute() {
    setRoute(null);
    setRouteStops([]);
    setRoutePlan(null);
    setRouteLoading(false);
    setRouteError(null);
    setRouteDetailsOpen(false);
    setRouteSheetHeight(null);
    setIsDraggingRouteSheet(false);
    setNavigationStarted(false);
    setFollowUserLocation(false);
    setNavigationError(null);
    setDirectionsOpen(false);
    setChoosingMapDestination(false);
    setSheetOpen(true);
  }

  function startNavigation() {
    if (!navigator.geolocation) {
      setNavigationError("Live location is not supported by this browser.");
      return;
    }
    if (!userLocation) {
      setNavigationError("Find your location before starting live directions.");
      return;
    }
    setNavigationError(null);
    setFollowUserLocation(true);
    setNavigationStarted(true);
    setRouteDetailsOpen(false);
  }

  function toggleSaved(id: string) {
    setSaved((current) =>
      current.includes(id)
        ? current.filter((savedId) => savedId !== id)
        : [...current, id],
    );
  }

  const listedDestinations =
    activeTab === "You"
      ? visibleDestinations.filter((place) => saved.includes(place.id))
      : visibleDestinations;

  function navigateTo(label: string) {
    if (label === "Explore" && activeTab === "Explore") {
      setSheetOpen((open) => !open);
      return;
    }

    setActiveTab(label);
    if (label === "Explore") setSheetOpen(true);

    if (label === "Search") {
      document.querySelector<HTMLInputElement>(".search-bar input")?.focus();
    }
  }

  function beginSheetDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const sheet = event.currentTarget.closest(".destination-sheet");
    if (!sheet) return;

    const navHeight =
      document.querySelector(".bottom-nav")?.getBoundingClientRect().height ?? 0;
    const currentHeight = sheet.getBoundingClientRect().height;

    event.currentTarget.setPointerCapture(event.pointerId);
    sheetDrag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: currentHeight,
      currentHeight,
      maxHeight: window.innerHeight - navHeight,
    };
    sheetWasDragged.current = false;
    setIsDraggingSheet(true);
  }

  function moveSheet(event: PointerEvent<HTMLButtonElement>) {
    const drag = sheetDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const delta = event.clientY - drag.startY;
    if (Math.abs(delta) > 4) sheetWasDragged.current = true;

    const nextHeight = Math.min(
      drag.maxHeight,
      Math.max(0, drag.startHeight - delta),
    );
    drag.currentHeight = nextHeight;

    if (nextHeight <= 48) {
      setSheetOpen(false);
      setSheetHeight(null);
      setIsDraggingSheet(false);
      sheetDrag.current = null;
      return;
    }

    setSheetHeight(nextHeight);
  }

  function endSheetDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = sheetDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    sheetDrag.current = null;
    setIsDraggingSheet(false);

    if (drag.currentHeight <= 48) {
      setSheetOpen(false);
      setSheetHeight(null);
    } else {
      setSheetHeight(drag.currentHeight);
    }
  }

  function toggleSheetSize() {
    if (!sheetOpen) {
      sheetWasDragged.current = false;
      return;
    }

    if (sheetWasDragged.current) {
      sheetWasDragged.current = false;
      return;
    }

    const sheet = document.querySelector(".destination-sheet");
    if (!sheet) return;

    const navHeight =
      document.querySelector(".bottom-nav")?.getBoundingClientRect().height ?? 0;
    const maxHeight = window.innerHeight - navHeight;
    const defaultHeight = Math.min(132, Math.max(72, window.innerHeight * 0.086));
    const currentHeight = sheet.getBoundingClientRect().height;

    setSheetHeight(
      currentHeight >= maxHeight - 24 ? defaultHeight : maxHeight,
    );
  }

  function beginRouteSheetDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const sheet = event.currentTarget.closest(".directions-sheet");
    if (!sheet) return;

    const currentHeight = sheet.getBoundingClientRect().height;
    event.currentTarget.setPointerCapture(event.pointerId);
    routeSheetDrag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: currentHeight,
      currentHeight,
      maxHeight: window.innerHeight - 8,
    };
    routeSheetWasDragged.current = false;
    setRouteSheetHeight(currentHeight);
    setIsDraggingRouteSheet(true);
  }

  function moveRouteSheet(event: PointerEvent<HTMLButtonElement>) {
    const drag = routeSheetDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const delta = event.clientY - drag.startY;
    if (Math.abs(delta) > 4) routeSheetWasDragged.current = true;
    const minHeight = Math.min(340, window.innerHeight * 0.7);
    const nextHeight = Math.min(
      drag.maxHeight,
      Math.max(minHeight, drag.startHeight - delta),
    );
    drag.currentHeight = nextHeight;
    setRouteSheetHeight(nextHeight);
    setRouteDetailsOpen(nextHeight > window.innerHeight * 0.58);
  }

  function endRouteSheetDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = routeSheetDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    routeSheetDrag.current = null;
    setIsDraggingRouteSheet(false);
    setRouteSheetHeight(drag.currentHeight);
    setRouteDetailsOpen(drag.currentHeight > window.innerHeight * 0.58);
  }

  function toggleRouteSheetDetails() {
    if (routeSheetWasDragged.current) {
      routeSheetWasDragged.current = false;
      return;
    }
    setRouteSheetHeight(null);
    setRouteDetailsOpen((expanded) => !expanded);
  }

  return (
    <main
      className={`app-shell${directionsOpen ? " directions-open" : ""}${route ? " route-active" : ""}${choosingMapDestination ? " map-select-open" : ""}`}
    >
      <CampusMapPanel
        center={mapCenter}
        destinations={destinations}
        destinationsLoading={destinationsLoading}
        destinationsError={destinationsError}
        onSelect={handleMapDestinationSelect}
        onMapClick={handleMapClick}
        onMapInteraction={handleMapInteraction}
        onMapCenterChange={setMapPickCenter}
        onMapZoomChange={setZoom}
        routeCoordinates={routePlan?.coordinates ?? null}
        fitRouteBounds={!hasManuallyPannedMap}
        selectingDestination={directionsOpen && choosingMapDestination}
        satellite={satellite}
        onToggleSatellite={() => setSatellite((value) => !value)}
        userLocation={userLocation}
        zoom={zoom}
        onZoomChange={setZoom}
        locationError={locationError}
        isLocating={isLocating}
        onLocateUser={locateUser}
        onOpenDirections={openDirections}
        query={query}
        onQueryChange={setQuery}
        navigationStarted={navigationStarted}
        routePlan={routePlan}
        activeManeuverIndex={activeManeuverIndex}
        routeMode={routeMode}
        routeName={route?.name ?? null}
        onEndNavigation={() => setNavigationStarted(false)}
      />

      <DestinationSheet
        activeTab={activeTab}
        isActive={sheetOpen && !route && !directionsOpen}
        isDragging={isDraggingSheet}
        sheetOpen={sheetOpen}
        sheetHeight={sheetHeight}
        listedDestinations={listedDestinations}
        locationsLoading={destinationsLoading}
        locationsError={destinationsError}
        saved={saved}
        onBeginDrag={beginSheetDrag}
        onMoveDrag={moveSheet}
        onEndDrag={endSheetDrag}
        onToggleSize={toggleSheetSize}
        onToggleSaved={toggleSaved}
        onChooseDestination={chooseDestination}
        onStartRoute={startRoute}
        onShowDetails={setDetails}
      />
      <BottomNavigation
        activeTab={activeTab}
        sheetOpen={sheetOpen}
        onNavigate={navigateTo}
      />

      {directionsOpen && (
        <DirectionsPicker
          choosingMapDestination={choosingMapDestination}
          addingRouteStop={addingRouteStop}
          routeOriginIsUser={routeOriginIsUser}
          locationError={locationError}
          routeError={routeError}
          routeMode={routeMode}
          destinationSearch={destinationSearch}
          routeDestinationOptions={routeDestinationOptions}
          mapPickCenter={mapPickCenter}
          onClose={closeDirectionsPicker}
          onLocateUser={locateUser}
          onSearchChange={setDestinationSearch}
          onModeChange={changeRouteMode}
          onChooseOnMap={() => setChoosingMapDestination(true)}
          onBackToSearch={() => setChoosingMapDestination(false)}
          onConfirmMapDestination={chooseMapCenterAsDestination}
          onSelectDestination={startRoute}
        />
      )}

      {route && !directionsOpen && (
        <DirectionsSheet
          route={route}
          routeStops={routeStops}
          routeMode={routeMode}
          routeOriginIsUser={routeOriginIsUser}
          routeLoading={routeLoading}
          routeError={routeError}
          routePlan={routePlan}
          routeDetailsOpen={routeDetailsOpen}
          isDragging={isDraggingRouteSheet}
          sheetHeight={routeSheetHeight}
          navigationStarted={navigationStarted}
          navigationError={navigationError}
          activeManeuverIndex={activeManeuverIndex}
          onBeginDrag={beginRouteSheetDrag}
          onMoveDrag={moveRouteSheet}
          onEndDrag={endRouteSheetDrag}
          onToggleDetails={toggleRouteSheetDetails}
          onAddStop={addRouteStop}
          onClose={closeRoute}
          onModeChange={changeRouteMode}
          onLocateUser={locateUser}
          onRetry={() => {
            setRouteLoading(true);
            setRouteError(null);
            setRouteRetry((attempt) => attempt + 1);
          }}
          onStartNavigation={startNavigation}
        />
      )}

      {details && (
        <DestinationDetailsModal
          destination={details}
          onClose={() => setDetails(null)}
          onGetDirections={() => {
            startRoute(details);
            setDetails(null);
          }}
        />
      )}
    </main>
  );
}
