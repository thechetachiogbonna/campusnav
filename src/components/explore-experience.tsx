"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  use,
  type PointerEvent,
} from "react";
import BottomNavigation from "@/components/bottom-navigation";
import CampusMapPanel from "@/components/campus-map-panel";
import CampusSearchOverlay, {
  type SearchShortcut,
} from "@/components/campus-search-overlay";
import DestinationDetailsModal from "@/components/destination-details-modal";
import DestinationSheet from "@/components/destination-sheet";
import DirectionsPicker from "@/components/directions-picker";
import DirectionsSheet from "@/components/directions-sheet";
import OfflineAccessPanel from "@/components/offline-access-panel";
import {
  ESUT_CAMPUS_CENTER,
  INITIAL_CAMPUS_ZOOM,
  type CampusMapDestination,
  type UserMapLocation,
} from "@/components/campus-map";
import { categories, type Destination } from "@/lib/campus-data";
import {
  isDestination,
  readOfflineCampusSnapshot,
  readSavedDestinationIds,
  saveOfflineCampusSnapshot,
  writeSavedDestinationIds,
} from "@/lib/offline-storage";
import {
  fetchCampusRoute,
  type CampusRoute,
  type DirectionsField,
  type RouteMode,
  type RouteOriginKind,
} from "@/lib/campus-routing";

type RouteOriginSelection = {
  kind: RouteOriginKind;
  label: string;
  coordinates: [number, number];
  destinationId: string | null;
};

const CAMPUS_CENTER_ORIGIN: RouteOriginSelection = {
  kind: "campus-center",
  label: "ESUT campus center",
  coordinates: ESUT_CAMPUS_CENTER,
  destinationId: null,
};

function createUserOriginSelection(
  location: UserMapLocation,
): RouteOriginSelection {
  return {
    kind: "user",
    label: "Your location",
    coordinates: [location.coordinates[0], location.coordinates[1]],
    destinationId: null,
  };
}

function getDistanceMeters(
  first: [number, number],
  second: [number, number],
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const [firstLatitude, firstLongitude] = first;
  const [secondLatitude, secondLongitude] = second;
  const latitudeDifference = radians(secondLatitude - firstLatitude);
  const longitudeDifference = radians(secondLongitude - firstLongitude);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(radians(firstLatitude)) *
      Math.cos(radians(secondLatitude)) *
      Math.sin(longitudeDifference / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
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

const MAX_LOCATION_ACCURACY_METERS = 100;

function isLocationAccurate(accuracy: number): boolean {
  return (
    Number.isFinite(accuracy) &&
    accuracy > 0 &&
    accuracy <= MAX_LOCATION_ACCURACY_METERS
  );
}

function formatLocationAccuracy(accuracy: number): string {
  if (!Number.isFinite(accuracy) || accuracy <= 0) {
    return "unknown";
  }
  if (accuracy >= 1000) {
    return `±${(accuracy / 1000).toFixed(1)} km`;
  }
  return `±${Math.round(accuracy)} m`;
}

function getLocationAccuracyIssue(
  accuracy: number,
  context: "home" | "current",
): string | null {
  if (!Number.isFinite(accuracy) || accuracy <= 0) {
    return context === "home"
      ? "Location accuracy could not be confirmed. Refetch your location or choose on the map instead."
      : "Your current location accuracy could not be confirmed. Refetch for a better fix.";
  }
  if (accuracy > MAX_LOCATION_ACCURACY_METERS) {
    const formatted = formatLocationAccuracy(accuracy);
    return context === "home"
      ? `Location accuracy is low (${formatted}), so your home pin may not be accurate. Move to an open area and refetch, or choose on the map.`
      : `Location accuracy is low (${formatted}). Move to an open area and refetch for a more accurate position.`;
  }
  return null;
}

function getGeolocationErrorMessage(
  error: unknown,
  messages: Record<number, string>,
  fallback: string,
) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "number"
  ) {
    return messages[error.code] ?? fallback;
  }
  return fallback;
}

async function fetchCampusDestinations(
  signal?: AbortSignal,
): Promise<Destination[]> {
  const response = await fetch("/api/campus/destinations", {
    cache: "no-store",
    signal,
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
  return body.destinations;
}

function subscribeToOnlineStatus(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function getOnlineStatus() {
  return navigator.onLine;
}

function getOnlineServerStatus() {
  return true;
}

type SearchPreferences = {
  recentDestinationIds: string[];
  homeDestinationId: string | null;
  homeLocation?: { coordinates: [number, number] } | null;
};

const SEARCH_PREFERENCES_KEY = "campusnav.search-preferences.v1";
const HOME_SETUP_DISMISSED_KEY = "campusnav.home-setup-dismissed.v1";

function isSearchPreferences(value: unknown): value is SearchPreferences {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const preferences = value as Record<string, unknown>;
  const homeLocation = preferences.homeLocation;
  const hasValidHomeLocation =
    homeLocation === undefined ||
    homeLocation === null ||
    (typeof homeLocation === "object" &&
      !Array.isArray(homeLocation) &&
      "coordinates" in homeLocation &&
      Array.isArray(homeLocation.coordinates) &&
      homeLocation.coordinates.length === 2 &&
      typeof homeLocation.coordinates[0] === "number" &&
      Number.isFinite(homeLocation.coordinates[0]) &&
      homeLocation.coordinates[0] >= -90 &&
      homeLocation.coordinates[0] <= 90 &&
      typeof homeLocation.coordinates[1] === "number" &&
      Number.isFinite(homeLocation.coordinates[1]) &&
      homeLocation.coordinates[1] >= -180 &&
      homeLocation.coordinates[1] <= 180);
  return (
    Array.isArray(preferences.recentDestinationIds) &&
    preferences.recentDestinationIds.every(
      (id) => typeof id === "string",
    ) &&
    (preferences.homeDestinationId === null ||
      typeof preferences.homeDestinationId === "string") &&
    hasValidHomeLocation
  );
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

type ExplorePageProps = {
  searchParams: Promise<{ panel?: string | string[] }>;
};

export default function Home({ searchParams }: ExplorePageProps) {
  const requestedPanel = use(searchParams).panel;
  const initialPanel =
    typeof requestedPanel === "string" ? requestedPanel : null;
  const isOnline = useSyncExternalStore(
    subscribeToOnlineStatus,
    getOnlineStatus,
    getOnlineServerStatus,
  );
  const [serviceWorkerRegistrationError, setServiceWorkerRegistrationError] =
    useState<string | null>(null);
  const serviceWorkerError =
    serviceWorkerRegistrationError ??
    (typeof navigator !== "undefined" && !("serviceWorker" in navigator)
      ? "This browser does not support offline app caching."
      : null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(initialPanel === "search");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const [searchPreferences, setSearchPreferences] = useState<SearchPreferences>({
    recentDestinationIds: [],
    homeDestinationId: null,
    homeLocation: null,
  });
  const [homeLocationPromptOpen, setHomeLocationPromptOpen] = useState(false);
  const [choosingHomeLocation, setChoosingHomeLocation] = useState(false);
  const [homeLocationError, setHomeLocationError] = useState<string | null>(null);
  const [homeLocationAccuracyIssue, setHomeLocationAccuracyIssue] = useState(false);
  const [isSavingHomeLocation, setIsSavingHomeLocation] = useState(false);
  const [pendingSearchShortcut, setPendingSearchShortcut] =
    useState<SearchShortcut | null>(null);
  const [searchHistoryExpanded, setSearchHistoryExpanded] = useState(false);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [searchStorageError, setSearchStorageError] = useState<string | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [destinationsLoading, setDestinationsLoading] = useState(true);
  const [destinationsError, setDestinationsError] = useState<string | null>(null);
  const [destinationLoadAttempt, setDestinationLoadAttempt] = useState(0);
  const [saved, setSaved] = useState<string[]>([]);
  const [savedPlacesStorageError, setSavedPlacesStorageError] = useState<string | null>(null);
  const [offlinePanelOpen, setOfflinePanelOpen] = useState(
    initialPanel === "offline",
  );
  const [offlineSnapshotAvailable, setOfflineSnapshotAvailable] = useState(false);
  const [offlineSnapshotUpdatedAt, setOfflineSnapshotUpdatedAt] = useState<number | null>(null);
  const [offlineStorageError, setOfflineStorageError] = useState<string | null>(null);
  const [offlineUpdateError, setOfflineUpdateError] = useState<string | null>(null);
  const [isUpdatingOfflineData, setIsUpdatingOfflineData] = useState(false);
  const [isUsingOfflineData, setIsUsingOfflineData] = useState(false);
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [zoom, setZoom] = useState(INITIAL_CAMPUS_ZOOM);
  const [mapCenter, setMapCenter] = useState(ESUT_CAMPUS_CENTER);
  const [satellite, setSatellite] = useState(false);
  const [userLocation, setUserLocation] = useState<UserMapLocation | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationAccuracyWarning, setLocationAccuracyWarning] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [route, setRoute] = useState<Destination | null>(null);
  const [routeStops, setRouteStops] = useState<Destination[]>([]);
  const [routeOriginSelection, setRouteOriginSelection] =
    useState<RouteOriginSelection>(CAMPUS_CENTER_ORIGIN);
  const routeOrigin = routeOriginSelection.coordinates;
  const routeOriginIsUser = routeOriginSelection.kind === "user";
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
  const [navigationVoiceEnabled, setNavigationVoiceEnabled] = useState(true);
  const [hasManuallyPannedMap, setHasManuallyPannedMap] = useState(false);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [directionsActiveField, setDirectionsActiveField] =
    useState<DirectionsField>("destination");
  const [choosingMapField, setChoosingMapField] =
    useState<DirectionsField | null>(null);
  const [addingRouteStop, setAddingRouteStop] = useState(false);
  const [originSearch, setOriginSearch] = useState("");
  const [destinationSearch, setDestinationSearch] = useState("");
  const [pendingHomeAsOrigin, setPendingHomeAsOrigin] = useState(false);
  const [mapPickCenter, setMapPickCenter] =
    useState<[number, number]>(ESUT_CAMPUS_CENTER);
  const [details, setDetails] = useState<Destination | null>(null);
  const [activeTab, setActiveTab] = useState(
    initialPanel === "saved" ? "Saved" : "Explore",
  );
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
  const navigationSpeechCues = useRef(new Set<string>());
  const searchPreferencesLoaded = useRef(false);
  const savedPlacesLoaded = useRef(false);
  const initialLocationRequested = useRef(false);
  const currentUserLocation = useRef<UserMapLocation | null>(null);
  const pendingLocationRequest = useRef<Promise<UserMapLocation> | null>(null);
  const originFollowsUserGpsRef = useRef(true);
  const pendingHomeAsOriginRef = useRef(false);

  useEffect(() => {
    searchPreferencesLoaded.current = true;
    const timeoutId = window.setTimeout(() => {
      let preferences: SearchPreferences = {
        recentDestinationIds: [],
        homeDestinationId: null,
        homeLocation: null,
      };

      try {
        const stored = window.localStorage.getItem(SEARCH_PREFERENCES_KEY);
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (!isSearchPreferences(parsed)) {
            throw new Error("Stored search preferences have an invalid format.");
          }
          preferences = { ...parsed, homeLocation: parsed.homeLocation ?? null };
          preferences.recentDestinationIds = [
            ...new Set(preferences.recentDestinationIds),
          ].slice(0, 20);
          setSearchPreferences(preferences);
        }
      } catch (error: unknown) {
        console.error("CampusNav search preferences could not be loaded.", error);
        setSearchStorageError(
          "Recent places and Home shortcut are unavailable in this browser.",
        );
      }

      if (preferences.homeDestinationId || preferences.homeLocation) return;
      try {
        if (window.localStorage.getItem(HOME_SETUP_DISMISSED_KEY) !== "true") {
          setHomeLocationPromptOpen(true);
        }
      } catch (error: unknown) {
        console.error("CampusNav home setup preference could not be read.", error);
        setHomeLocationError(
          "This browser could not remember your choice. Home locations stay on this device.",
        );
        setHomeLocationPromptOpen(true);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const displayDestinations = useCallback(
    (nextDestinations: Destination[], centerMap = false) => {
      setDestinations(nextDestinations);
      if (centerMap && nextDestinations.length > 0 && !currentUserLocation.current) {
        const center = getDestinationCenter(nextDestinations);
        setMapCenter(center);
        setMapPickCenter(center);
      }
    },
    [],
  );

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV === "development") {
      void (async () => {
        try {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(
            registrations
              .filter(
                (registration) =>
                  registration.scope === new URL("/", window.location.origin).href,
              )
              .map((registration) => registration.unregister()),
          );
          const cacheNames = await caches.keys();
          await Promise.all(
            cacheNames
              .filter((name) => name.startsWith("campusnav-"))
              .map((name) => caches.delete(name)),
          );
        } catch (error: unknown) {
          console.error(
            "CampusNav could not clear offline caching during development.",
            error,
          );
        }
      })();
      return;
    }

    void navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(() => setServiceWorkerReady(true))
      .catch((error: unknown) => {
        console.error("CampusNav could not prepare offline app caching.", error);
        setServiceWorkerRegistrationError(
          "The app could not be prepared for offline opening in this browser.",
        );
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDestinations() {
      let offlineSnapshot: Awaited<
        ReturnType<typeof readOfflineCampusSnapshot>
      > = null;
      setDestinationsError(null);

      try {
        offlineSnapshot = await readOfflineCampusSnapshot();
        if (controller.signal.aborted) return;
        if (offlineSnapshot) {
          displayDestinations(offlineSnapshot.destinations, true);
          setOfflineSnapshotAvailable(true);
          setOfflineSnapshotUpdatedAt(offlineSnapshot.updatedAt);
          setIsUsingOfflineData(!navigator.onLine);
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        console.error("Saved campus locations could not be read.", error);
        setOfflineStorageError(
          error instanceof Error
            ? error.message
            : "Saved campus locations could not be read.",
        );
      }

      try {
        const freshDestinations = await fetchCampusDestinations(
          controller.signal,
        );
        if (controller.signal.aborted) return;
        displayDestinations(freshDestinations, !offlineSnapshot);
        setDestinationsError(null);
        setIsUsingOfflineData(false);
        setDestinationsLoading(false);

        try {
          const snapshot = await saveOfflineCampusSnapshot(freshDestinations);
          if (controller.signal.aborted) return;
          setOfflineSnapshotAvailable(true);
          setOfflineSnapshotUpdatedAt(snapshot.updatedAt);
          setOfflineStorageError(null);
        } catch (error: unknown) {
          if (controller.signal.aborted) return;
          console.error("Campus locations could not be saved for offline use.", error);
          setOfflineStorageError(
            error instanceof Error
              ? error.message
              : "Campus locations could not be saved for offline use.",
          );
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        if (offlineSnapshot) {
          setIsUsingOfflineData(true);
          setDestinationsError(null);
        } else {
          setDestinationsError(
            error instanceof Error
              ? error.message
              : "Campus locations could not be loaded.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setDestinationsLoading(false);
      }
    }

    void loadDestinations();
    return () => controller.abort();
  }, [destinationLoadAttempt, displayDestinations]);

  useEffect(() => {
    if (!route || routeStops.length === 0) return;

    if (!isOnline) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      setRouteLoading(false);
      setRouteError("The route service took too long. Try again.");
      controller.abort();
    }, 15000);

    void Promise.resolve()
      .then(() => {
        if (controller.signal.aborted) return null;
        setRouteLoading(true);
        setRouteError(null);
        return fetchCampusRoute(
          [routeOrigin, ...routeStops.map((stop) => stop.coordinates)],
          routeMode,
          controller.signal,
        );
      })
      .then((plan) => {
        if (plan) setRoutePlan(plan);
      })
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
  }, [isOnline, route, routeMode, routeOrigin, routeRetry, routeStops]);

  const updateOfflineData = useCallback(async () => {
    if (!isOnline) {
      setOfflineUpdateError("Connect to the internet before updating campus places.");
      return;
    }

    setIsUpdatingOfflineData(true);
    setOfflineUpdateError(null);
    try {
      const freshDestinations = await fetchCampusDestinations();
      displayDestinations(freshDestinations);
      setDestinationsError(null);
      setIsUsingOfflineData(false);

      try {
        const snapshot = await saveOfflineCampusSnapshot(freshDestinations);
        setOfflineSnapshotAvailable(true);
        setOfflineSnapshotUpdatedAt(snapshot.updatedAt);
        setOfflineStorageError(null);
      } catch (error: unknown) {
        console.error("Campus locations could not be saved for offline use.", error);
        setOfflineUpdateError(
          error instanceof Error
            ? error.message
            : "Campus locations could not be saved for offline use.",
        );
      }
    } catch (error: unknown) {
      console.error("Campus locations could not be refreshed.", error);
      setOfflineUpdateError(
        error instanceof Error
          ? error.message
          : "Campus locations could not be refreshed.",
      );
    } finally {
      setIsUpdatingOfflineData(false);
    }
  }, [displayDestinations, isOnline]);

  const visibleDestinations = useMemo(() => {
    const term = query.trim().toLowerCase();
    return destinations.filter(
      (destination) =>
        !term ||
        `${destination.name} ${destination.subtitle}`.toLowerCase().includes(term),
    );
  }, [destinations, query]);

  const searchResults = useMemo(
    () => (query.trim() ? visibleDestinations.slice(0, 10) : []),
    [query, visibleDestinations],
  );
  const recentDestinations = useMemo(
    () =>
      searchPreferences.recentDestinationIds
        .map((id) => destinations.find((destination) => destination.id === id))
        .filter((destination): destination is Destination => Boolean(destination)),
    [destinations, searchPreferences.recentDestinationIds],
  );
  const homeDestination = searchPreferences.homeLocation
    ? {
        id: "saved-home-location",
        name: "Home",
        subtitle: "Saved on this device",
        status: "Saved home location",
        category: "home",
        label: "Home",
        coordinates: searchPreferences.homeLocation.coordinates,
        pointNumber: null,
        accuracyMeters: null,
        elevationMeters: null,
      }
    : destinations.find(
        (destination) => destination.id === searchPreferences.homeDestinationId,
      ) ?? null;
  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ?? null;
  const categoryDestinations = useMemo(
    () =>
      selectedCategoryId
        ? destinations.filter(
            (destination) => destination.category === selectedCategoryId,
          )
        : [],
    [destinations, selectedCategoryId],
  );

  const originDestinationOptions = useMemo(() => {
    const term = originSearch.trim().toLowerCase();
    return destinations.filter(
      (destination) =>
        !term ||
        `${destination.name} ${destination.subtitle}`
          .toLowerCase()
          .includes(term),
    );
  }, [destinations, originSearch]);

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

  const displayedRouteError =
    !isOnline && route && !routePlan
      ? "Live route planning needs an internet connection. Offline routing is not available yet."
      : routeError;

  const nearestRouteShapeIndex = useMemo(() => {
    if (!routePlan || !userLocation || routePlan.coordinates.length === 0) return 0;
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
    return nearestShapeIndex;
  }, [routePlan, userLocation]);

  const activeManeuverIndex = useMemo(() => {
    if (!routePlan || routePlan.maneuvers.length === 0) return 0;
    const upcomingManeuver = routePlan.maneuvers.findIndex(
      (maneuver) => maneuver.endShapeIndex >= nearestRouteShapeIndex,
    );
    return upcomingManeuver < 0
      ? routePlan.maneuvers.length - 1
      : upcomingManeuver;
  }, [nearestRouteShapeIndex, routePlan]);

  const distanceToNextManeuverMeters = useMemo(() => {
    if (!routePlan || !userLocation || routePlan.maneuvers.length === 0) {
      return null;
    }
    const maneuverIndex = Math.min(
      activeManeuverIndex + 1,
      routePlan.maneuvers.length - 1,
    );
    const maneuver = routePlan.maneuvers[maneuverIndex];
    const shapeIndex = Math.max(
      0,
      Math.min(maneuver.beginShapeIndex, routePlan.coordinates.length - 1),
    );
    const maneuverCoordinates =
      routePlan.coordinates[shapeIndex] ??
      routePlan.coordinates[routePlan.coordinates.length - 1];
    return maneuverCoordinates
      ? getDistanceMeters(userLocation.coordinates, maneuverCoordinates)
      : null;
  }, [activeManeuverIndex, routePlan, userLocation]);

  const routeProgress = useMemo(() => {
    if (!routePlan) return null;
    let totalShapeDistanceMeters = 0;
    let remainingShapeDistanceMeters = 0;
    for (let index = 1; index < routePlan.coordinates.length; index += 1) {
      const segmentDistance = getDistanceMeters(
        routePlan.coordinates[index - 1],
        routePlan.coordinates[index],
      );
      totalShapeDistanceMeters += segmentDistance;
      if (index > nearestRouteShapeIndex) {
        remainingShapeDistanceMeters += segmentDistance;
      }
    }
    const remainingFraction =
      totalShapeDistanceMeters > 0
        ? Math.min(1, remainingShapeDistanceMeters / totalShapeDistanceMeters)
        : 1;
    return {
      distanceKm: routePlan.distanceKm * remainingFraction,
      durationSeconds: routePlan.durationSeconds * remainingFraction,
    };
  }, [nearestRouteShapeIndex, routePlan]);

  const speakNavigation = useCallback((message: string) => {
    if (!("speechSynthesis" in window)) {
      return false;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "en-NG";
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
    return true;
  }, []);

  useEffect(() => {
    if (!navigationStarted || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coordinates: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        const location: UserMapLocation = {
          coordinates,
          accuracy: position.coords.accuracy,
        };
        const accuracyIssue = getLocationAccuracyIssue(
          location.accuracy,
          "current",
        );
        if (accuracyIssue) {
          setLocationAccuracyWarning(accuracyIssue);
          if (Number.isFinite(location.accuracy) && location.accuracy > 0) {
            setUserLocation(location);
          }
          return;
        }
        setLocationAccuracyWarning(null);
        currentUserLocation.current = location;
        setUserLocation(location);
        if (followUserLocation) {
          setMapCenter(coordinates);
        }
        setNavigationError(
          navigationVoiceEnabled && !("speechSynthesis" in window)
            ? "Spoken directions are not supported in this browser."
            : null,
        );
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
  }, [followUserLocation, navigationStarted, navigationVoiceEnabled]);

  useEffect(() => {
    if (!navigationStarted || !navigationVoiceEnabled || !routePlan) return;
    const targetIndex = Math.min(
      activeManeuverIndex + 1,
      routePlan.maneuvers.length - 1,
    );
    const targetManeuver = routePlan.maneuvers[targetIndex];
    if (!targetManeuver || distanceToNextManeuverMeters === null) return;

    const isArrival = /arriv|destination/i.test(targetManeuver.instruction);
    const phase =
      distanceToNextManeuverMeters <= 15
        ? "now"
        : distanceToNextManeuverMeters <= 60
          ? "approach"
          : null;
    if (!phase) return;

    const cueKey = `${targetIndex}:${phase}`;
    if (navigationSpeechCues.current.has(cueKey)) return;
    navigationSpeechCues.current.add(cueKey);

    if (isArrival) {
      speakNavigation(
        phase === "now"
          ? `You have arrived at ${route?.name ?? "your destination"}.`
          : `In ${Math.max(10, Math.round(distanceToNextManeuverMeters / 10) * 10)} meters, you will arrive at ${route?.name ?? "your destination"}.`,
      );
      return;
    }
    speakNavigation(
      phase === "now"
        ? `Now, ${targetManeuver.instruction}.`
        : `In ${Math.max(10, Math.round(distanceToNextManeuverMeters / 10) * 10)} meters, ${targetManeuver.instruction}.`,
    );
  }, [
    activeManeuverIndex,
    distanceToNextManeuverMeters,
    navigationStarted,
    navigationVoiceEnabled,
    route,
    routePlan,
    speakNavigation,
  ]);

  useEffect(() => {
    if (navigationStarted && navigationVoiceEnabled) return;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [navigationStarted, navigationVoiceEnabled]);

  function chooseDestination(destination: CampusMapDestination) {
    setQuery(destination.name);
  }

  const openSearch = useCallback(() => {
    if (!searchPreferencesLoaded.current) {
      searchPreferencesLoaded.current = true;
      try {
        const stored = window.localStorage.getItem(SEARCH_PREFERENCES_KEY);
        if (stored) {
          const preferences: unknown = JSON.parse(stored);
          if (!isSearchPreferences(preferences)) {
            throw new Error("Stored search preferences have an invalid format.");
          }
          setSearchPreferences({
            ...preferences,
            recentDestinationIds: [
              ...new Set(preferences.recentDestinationIds),
            ].slice(0, 20),
          });
        }
      } catch (error: unknown) {
        console.error("CampusNav search preferences could not be loaded.", error);
        setSearchStorageError(
          "Recent places and Home shortcut are unavailable in this browser.",
        );
      }
    }
    setSearchOpen(true);
    setSelectedCategoryId(null);
    setSearchHistoryExpanded(false);
    setSearchNotice(null);
  }, []);

  function saveSearchPreferences(preferences: SearchPreferences) {
    setSearchPreferences(preferences);
    try {
      window.localStorage.setItem(
        SEARCH_PREFERENCES_KEY,
        JSON.stringify(preferences),
      );
      setSearchStorageError(null);
    } catch (error: unknown) {
      console.error("CampusNav search preferences could not be saved.", error);
      setSearchStorageError(
        "Recent places and Home shortcut could not be saved in this browser.",
      );
    }
  }

  function closeSearch() {
    setSearchOpen(false);
    setSelectedCategoryId(null);
    setActiveTab("Explore");
    setPendingSearchShortcut(null);
    setSearchNotice(null);
    setQuery("");
    setSheetHeight(null);
  }

  function openCategoryResults(categoryId: string, label: string) {
    setSelectedCategoryId(categoryId);
    setQuery(label);
    setSearchOpen(false);
    setActiveTab("Explore");
    setSheetOpen(true);
    setSheetHeight(Math.max(320, Math.round(window.innerHeight * 0.62)));
  }

  function closeCategoryResults() {
    setSelectedCategoryId(null);
    setQuery("");
    setSheetHeight(null);
    setSheetOpen(false);
  }

  function selectSearchDestination(destination: Destination) {
    const recentDestinationIds = [
      destination.id,
      ...searchPreferences.recentDestinationIds.filter(
        (id) => id !== destination.id,
      ),
    ].slice(0, 20);
    const nextPreferences = {
      ...searchPreferences,
      recentDestinationIds,
    };

    if (pendingSearchShortcut === "home") {
      saveSearchPreferences({
        ...nextPreferences,
        homeDestinationId: destination.id,
        homeLocation: null,
      });
      setHomeLocationPromptOpen(false);
      try {
        window.localStorage.setItem(HOME_SETUP_DISMISSED_KEY, "true");
      } catch (error: unknown) {
        console.error("CampusNav home setup choice could not be saved.", error);
        setSearchStorageError(
          "Home was saved, but this browser could not remember the setup choice.",
        );
      }
      setPendingSearchShortcut(null);
      setQuery("");
      setSearchNotice(`${destination.name} saved as Home.`);
      return;
    }

    saveSearchPreferences(nextPreferences);
    chooseDestination(destination);
    setMapCenter(destination.coordinates);
    setActiveTab("Explore");
    setSheetOpen(true);
    setSheetHeight(null);
    setSearchOpen(false);
    setSearchNotice(null);
  }

  function chooseSearchShortcut(shortcut: SearchShortcut) {
    if (homeDestination) {
      closeSearch();
      startRoute(homeDestination);
      return;
    }

    setPendingSearchShortcut(shortcut);
    setSearchNotice(null);
    setQuery("");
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

  const applyRouteOrigin = useCallback(
    (selection: RouteOriginSelection, followsUserGps: boolean) => {
      originFollowsUserGpsRef.current = followsUserGps;
      setRouteOriginSelection(selection);
    },
    [],
  );

  const selectRouteOrigin = useCallback(
    (selection: RouteOriginSelection) => {
      if (
        (route && !addingRouteStop) ||
        (addingRouteStop && routeStops.length > 0)
      ) {
        const overlapsStop = routeStops.some(
          (stop) =>
            (selection.destinationId !== null &&
              stop.id === selection.destinationId) ||
            getDistanceMeters(selection.coordinates, stop.coordinates) < 5,
        );
        if (overlapsStop) {
          setRouteError("Start and destination cannot be the same location.");
          return;
        }
      }

      applyRouteOrigin(selection, selection.kind === "user");
      setRouteError(null);
      setLocationError(null);
      setOriginSearch("");
      setChoosingMapField(null);

      if (route && !addingRouteStop) {
        setRouteLoading(true);
        setRoutePlan(null);
        setDirectionsOpen(false);
        setSheetOpen(false);
        setMapCenter(selection.coordinates);
      } else {
        setDirectionsActiveField("destination");
      }
    },
    [addingRouteStop, applyRouteOrigin, route, routeStops],
  );

  const saveHomeLocation = useCallback((coordinates: [number, number]) => {
    const preferences: SearchPreferences = {
      ...searchPreferences,
      homeDestinationId: null,
      homeLocation: { coordinates },
    };
    try {
      window.localStorage.setItem(
        SEARCH_PREFERENCES_KEY,
        JSON.stringify(preferences),
      );
    } catch (error: unknown) {
      console.error("CampusNav home location could not be saved.", error);
      setHomeLocationError(
        "Home could not be saved on this device. Check your browser storage settings and try again.",
      );
      return;
    }

    setSearchPreferences(preferences);
    setSearchStorageError(null);
    setHomeLocationError(null);
    setChoosingHomeLocation(false);
    setHomeLocationPromptOpen(false);
    if (pendingHomeAsOriginRef.current) {
      pendingHomeAsOriginRef.current = false;
      setPendingHomeAsOrigin(false);
      selectRouteOrigin({
        kind: "home",
        label: "Home",
        coordinates,
        destinationId: null,
      });
    } else if (!directionsOpen && !route) {
      setSheetOpen(true);
    }
    try {
      window.localStorage.setItem(HOME_SETUP_DISMISSED_KEY, "true");
    } catch (error: unknown) {
      console.error("CampusNav home setup choice could not be saved.", error);
      setSearchStorageError(
        "Your Home location was saved, but this browser could not remember the setup choice.",
      );
    }
  }, [directionsOpen, route, searchPreferences, selectRouteOrigin]);

  const requestUserLocation = useCallback(
    (options?: PositionOptions, forceRefetch = false): Promise<UserMapLocation> => {
      if (
        !forceRefetch &&
        currentUserLocation.current &&
        isLocationAccurate(currentUserLocation.current.accuracy)
      ) {
        return Promise.resolve(currentUserLocation.current);
      }
      if (!forceRefetch && pendingLocationRequest.current) {
        return pendingLocationRequest.current;
      }

      const request = new Promise<UserMapLocation>((resolve, reject) => {
        try {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const location: UserMapLocation = {
                coordinates: [
                  position.coords.latitude,
                  position.coords.longitude,
                ],
                accuracy: position.coords.accuracy,
              };
              if (isLocationAccurate(location.accuracy)) {
                currentUserLocation.current = location;
                setUserLocation(location);
                setLocationAccuracyWarning(null);
              }
              setLocationError(null);
              if (pendingLocationRequest.current === request) {
                pendingLocationRequest.current = null;
              }
              resolve(location);
            },
            (error) => {
              if (pendingLocationRequest.current === request) {
                pendingLocationRequest.current = null;
              }
              reject(error);
            },
            options,
          );
        } catch (error: unknown) {
          if (pendingLocationRequest.current === request) {
            pendingLocationRequest.current = null;
          }
          reject(error);
        }
      });

      pendingLocationRequest.current = request;
      return request;
    },
    [],
  );

  const applyLocatedUser = useCallback(
    (location: UserMapLocation, mode?: "home" | "origin") => {
      const saveAsHome = mode === "home";
      const forceAsOrigin = mode === "origin";
      const accuracyIssue = getLocationAccuracyIssue(
        location.accuracy,
        saveAsHome ? "home" : "current",
      );

      if (accuracyIssue) {
        if (saveAsHome) {
          setHomeLocationError(accuracyIssue);
          setHomeLocationAccuracyIssue(true);
          setIsSavingHomeLocation(false);
        } else {
          setLocationAccuracyWarning(accuracyIssue);
          setLocationError(null);
          if (Number.isFinite(location.accuracy) && location.accuracy > 0) {
            setUserLocation(location);
          }
        }
        setIsLocating(false);
        return;
      }

      const coordinates: [number, number] = [
        location.coordinates[0],
        location.coordinates[1],
      ];
      currentUserLocation.current = location;
      setUserLocation(location);
      setMapCenter(coordinates);
      if (saveAsHome) {
        setHomeLocationAccuracyIssue(false);
        setLocationAccuracyWarning(null);
        saveHomeLocation(coordinates);
        setIsSavingHomeLocation(false);
      } else {
        setLocationError(null);
        setLocationAccuracyWarning(null);
      }
      if (navigationStarted) setFollowUserLocation(true);
      if (
        forceAsOrigin ||
        (originFollowsUserGpsRef.current && (directionsOpen || route))
      ) {
        const nextSelection = createUserOriginSelection(location);
        if (forceAsOrigin && route && !addingRouteStop) {
          selectRouteOrigin(nextSelection);
        } else {
          applyRouteOrigin(nextSelection, true);
          if (forceAsOrigin && directionsOpen) {
            setDirectionsActiveField("destination");
          }
          if (route) {
            setRouteLoading(true);
            setRoutePlan(null);
          }
        }
      }
      setIsLocating(false);
    },
    [
      addingRouteStop,
      applyRouteOrigin,
      directionsOpen,
      navigationStarted,
      route,
      saveHomeLocation,
      selectRouteOrigin,
    ],
  );

  const applyLocatedUserRef = useRef(applyLocatedUser);
  useEffect(() => {
    applyLocatedUserRef.current = applyLocatedUser;
  });

  const locateUser = useCallback(
    (mode?: "home" | "origin", forceRefetch = false) => {
      const saveAsHome = mode === "home";
      const shouldRefetch = forceRefetch || saveAsHome;
      if (saveAsHome) {
        setHomeLocationError(null);
        setHomeLocationAccuracyIssue(false);
      } else {
        setLocationError(null);
        if (shouldRefetch) {
          setLocationAccuracyWarning(null);
        }
      }

      const storedLocation = currentUserLocation.current;
      if (
        !shouldRefetch &&
        storedLocation &&
        isLocationAccurate(storedLocation.accuracy)
      ) {
        applyLocatedUserRef.current(storedLocation, mode);
        return;
      }

      if (!navigator.geolocation) {
        const message =
          "Location is not supported by this browser. You can choose Home on the map instead.";
        if (saveAsHome) {
          setHomeLocationError(message);
          setIsSavingHomeLocation(false);
        } else {
          setLocationError(message);
        }
        return;
      }

      if (saveAsHome) {
        setIsSavingHomeLocation(true);
      }
      setIsLocating(true);
      void requestUserLocation(
        {
          enableHighAccuracy: true,
          timeout: saveAsHome ? 20000 : 15000,
          maximumAge: shouldRefetch ? 0 : 60000,
        },
        shouldRefetch,
      )
        .then((location) => {
          applyLocatedUserRef.current(location, mode);
        })
        .catch((error: unknown) => {
          const message = getGeolocationErrorMessage(
            error,
            {
              1: "Location access was denied. Allow precise location access in your browser settings, then try again.",
              2: "Your location is unavailable right now.",
              3: "Location request timed out. Try again.",
            },
            "Unable to get your location.",
          );
          if (saveAsHome) {
            setHomeLocationError(message);
            setHomeLocationAccuracyIssue(false);
            setIsSavingHomeLocation(false);
          } else {
            setLocationError(message);
            setLocationAccuracyWarning(null);
          }
          setIsLocating(false);
        });
    },
    [requestUserLocation],
  );

  useEffect(() => {
    if (initialLocationRequested.current) return;
    initialLocationRequested.current = true;
    locateUser();
  }, [locateUser]);

  function retryDestinationLoad() {
    setDestinationsError(null);
    setDestinationsLoading(true);
    setDestinationLoadAttempt((attempt) => attempt + 1);
  }

  function openDirections() {
    setDirectionsOpen(true);
    setDirectionsActiveField("destination");
    setChoosingMapField(null);
    setAddingRouteStop(false);
    setOriginSearch("");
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
    const storedLocation = currentUserLocation.current ?? userLocation;
    applyRouteOrigin(
      storedLocation
        ? createUserOriginSelection(storedLocation)
        : CAMPUS_CENTER_ORIGIN,
      true,
    );
  }

  function openOriginPicker() {
    setDirectionsOpen(true);
    setDirectionsActiveField("origin");
    setChoosingMapField(null);
    setAddingRouteStop(false);
    setOriginSearch("");
    setDestinationSearch("");
    setRouteError(null);
  }

  function closeDirectionsPicker() {
    setDirectionsOpen(false);
    setChoosingMapField(null);
    setAddingRouteStop(false);
    setOriginSearch("");
    if (!route) setSheetOpen(true);
  }

  function selectUserLocationOrigin() {
    const storedLocation = currentUserLocation.current;
    if (storedLocation && isLocationAccurate(storedLocation.accuracy)) {
      selectRouteOrigin(createUserOriginSelection(storedLocation));
      return;
    }
    locateUser("origin", true);
  }

  function selectHomeOrigin() {
    if (homeDestination) {
      selectRouteOrigin({
        kind: "home",
        label:
          homeDestination.name === "Home"
            ? "Home"
            : `Home (${homeDestination.name})`,
        coordinates: homeDestination.coordinates,
        destinationId: searchPreferences.homeDestinationId,
      });
      return;
    }
    pendingHomeAsOriginRef.current = true;
    setPendingHomeAsOrigin(true);
    setHomeLocationError(null);
    setHomeLocationPromptOpen(true);
  }

  function selectCampusCenterOrigin() {
    selectRouteOrigin(CAMPUS_CENTER_ORIGIN);
  }

  function beginHomeLocationSelection() {
    setHomeLocationError(null);
    setHomeLocationPromptOpen(false);
    setChoosingHomeLocation(true);
    setMapPickCenter(mapCenter);
    setSheetOpen(false);
    setSheetHeight(null);
  }

  function cancelHomeLocationSelection() {
    setChoosingHomeLocation(false);
    setHomeLocationPromptOpen(true);
    if (!pendingHomeAsOriginRef.current && !directionsOpen && !route) {
      setSheetOpen(true);
    }
  }

  function dismissHomeLocationPrompt() {
    pendingHomeAsOriginRef.current = false;
    setPendingHomeAsOrigin(false);
    try {
      window.localStorage.setItem(HOME_SETUP_DISMISSED_KEY, "true");
      setHomeLocationPromptOpen(false);
      setHomeLocationError(null);
    } catch (error: unknown) {
      console.error("CampusNav home setup choice could not be saved.", error);
      setHomeLocationError(
        "Your choice could not be saved in this browser. You can try again or set Home now.",
      );
    }
  }

  function startRoute(destination: Destination) {
    let nextStops: Destination[];
    if (addingRouteStop && routeStops.length > 0) {
      if (routeStops.some((stop) => stop.id === destination.id)) {
        setRouteError("That destination is already on this route.");
        setDirectionsOpen(true);
        return;
      }
      if (
        destination.id === routeOriginSelection.destinationId ||
        getDistanceMeters(routeOriginSelection.coordinates, destination.coordinates) < 5
      ) {
        setRouteError("That stop is the same as your starting point.");
        setDirectionsOpen(true);
        return;
      }

      const finalStop = routeStops[routeStops.length - 1];
      nextStops = [...routeStops.slice(0, -1), destination, finalStop];
    } else {
      if (directionsOpen) {
        if (
          destination.id === routeOriginSelection.destinationId ||
          getDistanceMeters(routeOriginSelection.coordinates, destination.coordinates) < 5
        ) {
          setRouteError("Start and destination cannot be the same location.");
          setDirectionsOpen(true);
          return;
        }
      }
      nextStops = [destination];
    }

    const storedLocation = currentUserLocation.current ?? userLocation;
    const startSelection =
      directionsOpen || addingRouteStop
        ? routeOriginSelection
        : storedLocation
          ? createUserOriginSelection(storedLocation)
          : CAMPUS_CENTER_ORIGIN;

    if (!directionsOpen && !addingRouteStop) {
      applyRouteOrigin(startSelection, true);
    }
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
    setChoosingMapField(null);
    setAddingRouteStop(false);
    setOriginSearch("");
    setSheetOpen(false);
    setMapCenter(startSelection.coordinates);
  }

  function handleMapInteraction() {
    setHasManuallyPannedMap(true);
    if (navigationStarted) setFollowUserLocation(false);
  }

  function handleMapClick(coordinates: [number, number]) {
    if (choosingHomeLocation) {
      setMapPickCenter(coordinates);
      setMapCenter(coordinates);
      return;
    }
    if (!directionsOpen || choosingMapField === null) return;
    setMapPickCenter(coordinates);
    setMapCenter(coordinates);
  }

  function handleMapDestinationSelect(destination: CampusMapDestination) {
    if (choosingHomeLocation) {
      saveHomeLocation(destination.coordinates);
      return;
    }
    if (directionsOpen && choosingMapField !== null) {
      const matchingDestination = destinations.find(
        (place) => place.id === destination.id,
      );
      if (matchingDestination) {
        if (choosingMapField === "origin") {
          selectRouteOrigin({
            kind: "place",
            label: matchingDestination.name,
            coordinates: matchingDestination.coordinates,
            destinationId: matchingDestination.id,
          });
        } else {
          startRoute(matchingDestination);
        }
      }
      return;
    }
    chooseDestination(destination);
  }

  function chooseMapCenterPoint() {
    if (choosingMapField === "origin") {
      selectRouteOrigin({
        kind: "map-pin",
        label: "Pinned starting point",
        coordinates: mapPickCenter,
        destinationId: null,
      });
      return;
    }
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
    setDirectionsActiveField("destination");
    setOriginSearch("");
    setDestinationSearch("");
    setRouteError(null);
    setDirectionsOpen(true);
    setChoosingMapField(null);
  }

  function closeRoute() {
    endNavigation();
    setRoute(null);
    setRouteStops([]);
    setRoutePlan(null);
    setRouteLoading(false);
    setRouteError(null);
    setRouteDetailsOpen(false);
    setRouteSheetHeight(null);
    setIsDraggingRouteSheet(false);
    setDirectionsOpen(false);
    setChoosingMapField(null);
    setOriginSearch("");
    setSheetOpen(true);
  }

  function endNavigation() {
    setNavigationStarted(false);
    setFollowUserLocation(false);
    setNavigationError(null);
    navigationSpeechCues.current.clear();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function toggleNavigationVoice() {
    const nextEnabled = !navigationVoiceEnabled;
    setNavigationVoiceEnabled(nextEnabled);
    if (!nextEnabled && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (nextEnabled) {
      navigationSpeechCues.current.clear();
      if (!("speechSynthesis" in window)) {
        setNavigationError(
          "Spoken directions are not supported in this browser.",
        );
      }
    }
  }

  const beginNavigationWithLocation = useCallback(
    (location: UserMapLocation) => {
      const coordinates: [number, number] = [
        location.coordinates[0],
        location.coordinates[1],
      ];
      currentUserLocation.current = location;
      setUserLocation(location);
      if (
        !routeOriginIsUser ||
        getDistanceMeters(routeOrigin, coordinates) > 25
      ) {
        applyRouteOrigin(createUserOriginSelection(location), true);
        setRouteLoading(true);
        setRoutePlan(null);
        setRouteError(null);
      }
      setMapCenter(coordinates);
      setIsLocating(false);
      setNavigationError(
        navigationVoiceEnabled && !("speechSynthesis" in window)
          ? "Spoken directions are not supported in this browser."
          : null,
      );
      setFollowUserLocation(true);
      setNavigationStarted(true);
      setRouteDetailsOpen(false);
      setRouteSheetHeight(null);
      setIsDraggingRouteSheet(false);
      navigationSpeechCues.current.clear();
      if (navigationVoiceEnabled && "speechSynthesis" in window) {
        speakNavigation(
          `Navigation started to ${route?.name ?? "your destination"}.`,
        );
      }
    },
    [
      applyRouteOrigin,
      navigationVoiceEnabled,
      route,
      routeOrigin,
      routeOriginIsUser,
      speakNavigation,
    ],
  );

  const beginNavigationWithLocationRef = useRef(beginNavigationWithLocation);
  useEffect(() => {
    beginNavigationWithLocationRef.current = beginNavigationWithLocation;
  });

  function startNavigation() {
    if (!navigator.geolocation) {
      setNavigationError("Live location is not supported by this browser.");
      return;
    }
    setNavigationError(
      navigationVoiceEnabled && !("speechSynthesis" in window)
        ? "Spoken directions are not supported in this browser."
        : null,
    );

    const storedLocation = currentUserLocation.current;
    if (storedLocation && isLocationAccurate(storedLocation.accuracy)) {
      beginNavigationWithLocationRef.current(storedLocation);
      return;
    }

    setIsLocating(true);
    if (navigationVoiceEnabled && "speechSynthesis" in window) {
      speakNavigation("Finding your location. Starting navigation shortly.");
    }
    void requestUserLocation(
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
      true,
    )
      .then((location) => {
        const accuracyIssue = getLocationAccuracyIssue(
          location.accuracy,
          "current",
        );
        if (accuracyIssue) {
          setLocationAccuracyWarning(accuracyIssue);
        } else {
          setLocationAccuracyWarning(null);
        }
        beginNavigationWithLocationRef.current(location);
      })
      .catch((error: unknown) => {
        setIsLocating(false);
        setNavigationError(
          getGeolocationErrorMessage(
            error,
            {
              1: "Location access was denied. Allow it to start live directions.",
              2: "Your location is unavailable right now.",
              3: "Location request timed out. Try again.",
            },
            "Unable to get your location.",
          ),
        );
      });
  }

  const loadSavedPlaces = useCallback((): string[] | null => {
    if (savedPlacesLoaded.current) return saved;

    try {
      const savedIds = readSavedDestinationIds();
      savedPlacesLoaded.current = true;
      setSaved(savedIds);
      setSavedPlacesStorageError(null);
      return savedIds;
    } catch (error: unknown) {
      console.error("Saved places could not be loaded from this device.", error);
      setSavedPlacesStorageError(
        error instanceof Error
          ? error.message
          : "Saved places could not be loaded from this device.",
      );
      return null;
    }
  }, [saved]);

  function toggleSaved(id: string) {
    const current = savedPlacesLoaded.current ? saved : loadSavedPlaces();
    if (!current) return;

    const next = current.includes(id)
      ? current.filter((savedId) => savedId !== id)
      : [...current, id];
    try {
      writeSavedDestinationIds(next);
      savedPlacesLoaded.current = true;
      setSaved(next);
      setSavedPlacesStorageError(null);
    } catch (error: unknown) {
      console.error("Saved places could not be saved on this device.", error);
      setSavedPlacesStorageError(
        error instanceof Error
          ? error.message
          : "Saved places could not be saved on this device.",
      );
    }
  }

  const listedDestinations = selectedCategoryId
    ? categoryDestinations
    : activeTab === "Saved"
      ? visibleDestinations.filter((place) => saved.includes(place.id))
      : visibleDestinations;

  function navigateTo(label: string) {
    if (label === "Explore" && activeTab === "Explore") {
      if (selectedCategoryId) {
        setSelectedCategoryId(null);
        setQuery("");
        setSheetHeight(null);
      }
      setSheetOpen((open) => !open);
      return;
    }

    if (selectedCategoryId && label !== "Search") {
      setSelectedCategoryId(null);
      setQuery("");
      setSheetHeight(null);
    }

    setActiveTab(label);
    if (label === "Explore") setSheetOpen(true);
    if (label === "Saved") {
      loadSavedPlaces();
      setSheetOpen(true);
    }

    if (label === "Search") {
      openSearch();
    }
  }

  useEffect(() => {
    if (initialPanel !== "saved" && initialPanel !== "offline") return;
    const timeoutId = window.setTimeout(() => {
      loadSavedPlaces();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [initialPanel, loadSavedPlaces]);

  useEffect(() => {
    if (initialPanel !== "search") return;
    const timeoutId = window.setTimeout(openSearch, 0);
    return () => window.clearTimeout(timeoutId);
  }, [initialPanel, openSearch]);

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

  if (destinationsLoading || destinationsError) {
    return (
      <main className="app-shell">
        <div className="explore-route-loading">
          <div
            className="explore-initial-state"
            aria-busy={destinationsLoading || isLocating || !userLocation}
          >
            {destinationsLoading && (
              <p role="status">Loading surveyed places…</p>
            )}
            {destinationsError && (
              <p role="alert">{destinationsError}</p>
            )}
            {!userLocation &&
              (locationAccuracyWarning || locationError ? (
                <p role="alert">{locationAccuracyWarning ?? locationError}</p>
              ) : (
                <p role="status">Finding your location…</p>
              ))}
            {destinationsError && (
              <button
                type="button"
                onClick={retryDestinationLoad}
                disabled={destinationsLoading}
              >
                Retry surveyed places
              </button>
            )}
            {(locationAccuracyWarning || locationError) && (
              <button
                type="button"
                onClick={() => locateUser(undefined, true)}
                disabled={isLocating}
              >
                {locationAccuracyWarning ? "Refetch location" : "Retry location"}
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      className={`app-shell${directionsOpen ? " directions-open" : ""}${route ? " route-active" : ""}${choosingMapField !== null ? " map-select-open" : ""}${navigationStarted ? " navigation-active" : ""}${searchOpen ? " search-open" : ""}${choosingHomeLocation ? " home-location-active" : ""}`}
    >
      <CampusMapPanel
        center={mapCenter}
        destinations={selectedCategoryId ? categoryDestinations : destinations}
        destinationsError={destinationsError}
        isOnline={isOnline}
        isUsingOfflineData={isUsingOfflineData}
        onSelect={handleMapDestinationSelect}
        onMapClick={handleMapClick}
        onMapInteraction={handleMapInteraction}
        onMapCenterChange={setMapPickCenter}
        onMapZoomChange={setZoom}
        routeCoordinates={routePlan?.coordinates ?? null}
        routeOriginCoordinates={route && !routeOriginIsUser ? routeOrigin : null}
        fitRouteBounds={!hasManuallyPannedMap}
        selectingDestination={
          (directionsOpen && choosingMapField !== null) || choosingHomeLocation
        }
        satellite={satellite}
        onToggleSatellite={() => setSatellite((value) => !value)}
        userLocation={userLocation}
        zoom={zoom}
        onZoomChange={setZoom}
        locationError={locationError}
        locationAccuracyWarning={locationAccuracyWarning}
        isLocating={isLocating}
        onLocateUser={() => locateUser(undefined, true)}
        onRefetchLocation={() => locateUser(undefined, true)}
        onOpenDirections={openDirections}
        onOpenSearch={openSearch}
        onSelectCategory={openCategoryResults}
        selectedCategoryId={selectedCategoryId}
        query={query}
        navigationStarted={navigationStarted}
        routePlan={routePlan}
        activeManeuverIndex={activeManeuverIndex}
        distanceToNextManeuverMeters={distanceToNextManeuverMeters}
        routeMode={routeMode}
        routeName={route?.name ?? null}
        navigationVoiceEnabled={navigationVoiceEnabled}
        onToggleNavigationVoice={toggleNavigationVoice}
      />

      <DestinationSheet
        activeTab={activeTab}
        categoryTitle={selectedCategory?.label ?? null}
        isActive={sheetOpen && !route && !directionsOpen}
        isDragging={isDraggingSheet}
        sheetOpen={sheetOpen}
        sheetHeight={sheetHeight}
        listedDestinations={listedDestinations}
        locationsLoading={destinationsLoading}
        locationsError={
          activeTab === "Saved"
            ? savedPlacesStorageError ?? destinationsError
            : destinationsError
        }
        saved={saved}
        onBeginDrag={beginSheetDrag}
        onMoveDrag={moveSheet}
        onEndDrag={endSheetDrag}
        onToggleSize={toggleSheetSize}
        onCloseCategory={closeCategoryResults}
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
      {choosingHomeLocation && (
        <section
          className="home-location-picker"
          aria-label="Choose your home location"
        >
          <div className="home-location-picker-copy">
            <strong>Pin your home on the map</strong>
            <span>Move the map until the pin marks your home.</span>
          </div>
          {homeLocationError && (
            <p className="home-location-error" role="alert">
              {homeLocationError}
            </p>
          )}
          <div className="home-location-picker-actions">
            <button type="button" onClick={cancelHomeLocationSelection}>
              Cancel
            </button>
            <button
              type="button"
              className="home-location-save"
              onClick={() => saveHomeLocation(mapPickCenter)}
            >
              Save home
            </button>
          </div>
        </section>
      )}
      {homeLocationPromptOpen &&
        !choosingHomeLocation &&
        !searchOpen &&
        (!directionsOpen || pendingHomeAsOrigin) &&
        !offlinePanelOpen && (
          <div className="modal-backdrop home-location-backdrop">
            <section
              className="details-modal home-location-prompt"
              role="dialog"
              aria-modal="true"
              aria-labelledby="home-location-title"
            >
              <span className="modal-kicker">MAKE IT YOURS</span>
              <h2 id="home-location-title">Set your home location?</h2>
              <p>
                Make sure you&apos;re at home, then tap Use my current location
                and allow precise location access. CampusNav will save your
                GPS location on this device. If GPS isn&apos;t available, you can
                choose a spot on the map instead.
              </p>
              {homeLocationError && (
                <p className="home-location-error" role="alert">
                  {homeLocationError}
                </p>
              )}
              <div className="home-location-prompt-actions">
                <button
                  type="button"
                  className="home-location-save"
                  onClick={() => locateUser("home", true)}
                  disabled={isSavingHomeLocation}
                >
                  {isSavingHomeLocation
                    ? "Getting your location…"
                    : homeLocationAccuracyIssue
                      ? "Refetch location"
                      : "Use my current location"}
                </button>
                <button
                  type="button"
                  onClick={beginHomeLocationSelection}
                  disabled={isSavingHomeLocation}
                >
                  Choose on map instead
                </button>
                <button
                  type="button"
                  className="home-location-skip"
                  onClick={dismissHomeLocationPrompt}
                  disabled={isSavingHomeLocation}
                >
                  Not now
                </button>
              </div>
            </section>
          </div>
        )}
      {searchOpen && (
        <CampusSearchOverlay
          query={query}
          results={searchResults}
          recentDestinations={recentDestinations}
          suggestedDestinations={destinations}
          homeDestination={homeDestination}
          pendingShortcut={pendingSearchShortcut}
          historyExpanded={searchHistoryExpanded}
          loading={destinationsLoading}
          error={destinationsError}
          storageError={searchStorageError}
          notice={searchNotice}
          onQueryChange={setQuery}
          onClose={closeSearch}
          onSelectDestination={selectSearchDestination}
          onShortcutClick={chooseSearchShortcut}
          onShowMore={() => setSearchHistoryExpanded(true)}
        />
      )}

      {directionsOpen &&
        !choosingHomeLocation &&
        !(homeLocationPromptOpen && pendingHomeAsOrigin) && (
          <DirectionsPicker
            activeField={directionsActiveField}
            choosingMapField={choosingMapField}
            addingRouteStop={addingRouteStop}
            editingRouteOrigin={Boolean(route && !addingRouteStop)}
            currentDestinationName={route?.name ?? null}
            routeOriginLabel={routeOriginSelection.label}
            routeOriginKind={routeOriginSelection.kind}
            hasUserLocation={Boolean(userLocation)}
            isLocating={isLocating}
            homeDestination={homeDestination}
            locationError={locationError}
            locationAccuracyWarning={locationAccuracyWarning}
            routeError={displayedRouteError}
            routeMode={routeMode}
            originSearch={originSearch}
            destinationSearch={destinationSearch}
            originDestinationOptions={originDestinationOptions}
            routeDestinationOptions={routeDestinationOptions}
            mapPickCenter={mapPickCenter}
            onClose={closeDirectionsPicker}
            onChangeActiveField={(field) => {
              setRouteError(null);
              setDirectionsActiveField(field);
            }}
            onSelectUserOrigin={selectUserLocationOrigin}
            onRefetchLocation={() => locateUser("origin", true)}
            onSelectHomeOrigin={selectHomeOrigin}
            onSelectCampusCenterOrigin={selectCampusCenterOrigin}
            onSelectOriginDestination={(destination) =>
              selectRouteOrigin({
                kind: "place",
                label: destination.name,
                coordinates: destination.coordinates,
                destinationId: destination.id,
              })
            }
            onOriginSearchChange={setOriginSearch}
            onSearchChange={setDestinationSearch}
            onModeChange={changeRouteMode}
            onChooseOnMap={(field) => setChoosingMapField(field)}
            onBackToSearch={() => setChoosingMapField(null)}
            onConfirmMapPoint={chooseMapCenterPoint}
            onSelectDestination={startRoute}
          />
        )}

      {route && !directionsOpen && (
        <DirectionsSheet
          route={route}
          routeStops={routeStops}
          routeMode={routeMode}
          routeOriginIsUser={routeOriginIsUser}
          routeOriginLabel={routeOriginSelection.label}
          locationError={locationError}
          locationAccuracyWarning={locationAccuracyWarning}
          isLocating={isLocating}
          routeLoading={isOnline && routeLoading}
          routeError={displayedRouteError}
          routePlan={routePlan}
          routeDetailsOpen={routeDetailsOpen}
          isDragging={isDraggingRouteSheet}
          sheetHeight={routeSheetHeight}
          navigationStarted={navigationStarted}
          navigationError={navigationError}
          activeManeuverIndex={activeManeuverIndex}
          remainingDistanceKm={routeProgress?.distanceKm ?? routePlan?.distanceKm ?? 0}
          remainingDurationSeconds={routeProgress?.durationSeconds ?? routePlan?.durationSeconds ?? 0}
          navigationStarting={isLocating}
          onBeginDrag={beginRouteSheetDrag}
          onMoveDrag={moveRouteSheet}
          onEndDrag={endRouteSheetDrag}
          onToggleDetails={toggleRouteSheetDetails}
          onAddStop={addRouteStop}
          onClose={closeRoute}
          onModeChange={changeRouteMode}
          onLocateUser={() => locateUser("origin", true)}
          onRefetchLocation={() => locateUser("origin", true)}
          onChangeOrigin={openOriginPicker}
          onRetry={() => {
            setRouteLoading(true);
            setRouteError(null);
            setRouteRetry((attempt) => attempt + 1);
          }}
          onStartNavigation={startNavigation}
          onEndNavigation={endNavigation}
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
      <OfflineAccessPanel
        isOpen={offlinePanelOpen}
        isOnline={isOnline}
        serviceWorkerReady={serviceWorkerReady}
        serviceWorkerError={serviceWorkerError}
        campusDataReady={offlineSnapshotAvailable}
        isUsingOfflineData={isUsingOfflineData}
        lastUpdatedAt={offlineSnapshotUpdatedAt}
        savedPlacesCount={saved.length}
        savedPlacesError={savedPlacesStorageError}
        updateError={offlineUpdateError ?? offlineStorageError}
        isUpdating={isUpdatingOfflineData}
        onClose={() => setOfflinePanelOpen(false)}
        onUpdate={updateOfflineData}
      />
    </main>
  );
}
