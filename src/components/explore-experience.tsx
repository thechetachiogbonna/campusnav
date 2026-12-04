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
  type RouteMode,
} from "@/lib/campus-routing";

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
  workDestinationId: string | null;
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
    hasValidHomeLocation &&
    (preferences.workDestinationId === null ||
      typeof preferences.workDestinationId === "string")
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
    workDestinationId: null,
  });
  const [homeLocationPromptOpen, setHomeLocationPromptOpen] = useState(false);
  const [choosingHomeLocation, setChoosingHomeLocation] = useState(false);
  const [homeLocationError, setHomeLocationError] = useState<string | null>(null);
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
  const [navigationVoiceEnabled, setNavigationVoiceEnabled] = useState(true);
  const [hasManuallyPannedMap, setHasManuallyPannedMap] = useState(false);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [choosingMapDestination, setChoosingMapDestination] = useState(false);
  const [addingRouteStop, setAddingRouteStop] = useState(false);
  const [destinationSearch, setDestinationSearch] = useState("");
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

  useEffect(() => {
    searchPreferencesLoaded.current = true;
    const timeoutId = window.setTimeout(() => {
      let preferences: SearchPreferences = {
        recentDestinationIds: [],
        homeDestinationId: null,
        homeLocation: null,
        workDestinationId: null,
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
          "Recent places and Home/Work shortcuts are unavailable in this browser.",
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
  const workDestination =
    destinations.find(
      (destination) => destination.id === searchPreferences.workDestinationId,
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
        setUserLocation({
          coordinates,
          accuracy: position.coords.accuracy,
        });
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
          "Recent places and Home/Work shortcuts are unavailable in this browser.",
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
        "Recent places and Home/Work shortcuts could not be saved in this browser.",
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
    if (pendingSearchShortcut === "work") {
      saveSearchPreferences({
        ...nextPreferences,
        workDestinationId: destination.id,
      });
      setPendingSearchShortcut(null);
      setQuery("");
      setSearchNotice(`${destination.name} saved as Work.`);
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
    const destinationId =
      shortcut === "home"
        ? searchPreferences.homeDestinationId
        : searchPreferences.workDestinationId;
    const destination =
      shortcut === "home"
        ? homeDestination
        : destinations.find((place) => place.id === destinationId);
    if (destination) {
      if (shortcut === "home") {
        closeSearch();
        startRoute(destination);
        return;
      }
      selectSearchDestination(destination);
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
    setSheetOpen(true);
    try {
      window.localStorage.setItem(HOME_SETUP_DISMISSED_KEY, "true");
    } catch (error: unknown) {
      console.error("CampusNav home setup choice could not be saved.", error);
      setSearchStorageError(
        "Your Home location was saved, but this browser could not remember the setup choice.",
      );
    }
  }, [searchPreferences]);

  const locateUser = useCallback((saveAsHome = false) => {
    if (saveAsHome) {
      setHomeLocationError(null);
      setIsSavingHomeLocation(true);
    } else {
      setLocationError(null);
    }
    if (!navigator.geolocation) {
      const message = "Location is not supported by this browser. You can choose Home on the map instead.";
      if (saveAsHome) {
        setHomeLocationError(message);
        setIsSavingHomeLocation(false);
      } else {
        setLocationError(message);
      }
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        const location = {
          coordinates,
          accuracy: position.coords.accuracy,
        };
        currentUserLocation.current = location;
        setUserLocation(location);
        setMapCenter(coordinates);
        if (saveAsHome) saveHomeLocation(coordinates);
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
        if (saveAsHome) setIsSavingHomeLocation(false);
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "Location access was denied. Allow precise location access in your browser settings, then try again.",
          2: "Your location is unavailable right now.",
          3: "Location request timed out. Try again.",
        };
        const message = messages[error.code] ?? "Unable to get your location.";
        if (saveAsHome) {
          setHomeLocationError(message);
          setIsSavingHomeLocation(false);
        } else {
          setLocationError(message);
        }
        setIsLocating(false);
      },
      {
        enableHighAccuracy: true,
        timeout: saveAsHome ? 20000 : 15000,
        maximumAge: saveAsHome ? 0 : 60000,
      },
    );
  }, [
    directionsOpen,
    navigationStarted,
    route,
    saveHomeLocation,
  ]);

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
    setSheetOpen(true);
  }

  function dismissHomeLocationPrompt() {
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
    if (choosingHomeLocation) {
      setMapPickCenter(coordinates);
      setMapCenter(coordinates);
      return;
    }
    if (!directionsOpen || !choosingMapDestination) return;
    setMapPickCenter(coordinates);
    setMapCenter(coordinates);
  }

  function handleMapDestinationSelect(destination: CampusMapDestination) {
    if (choosingHomeLocation) {
      saveHomeLocation(destination.coordinates);
      return;
    }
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
    setChoosingMapDestination(false);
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
    setIsLocating(true);
    if (navigationVoiceEnabled && "speechSynthesis" in window) {
      speakNavigation("Finding your location. Starting navigation shortly.");
    }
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
        if (
          !routeOriginIsUser ||
          getDistanceMeters(routeOrigin, coordinates) > 25
        ) {
          setRouteOrigin(coordinates);
          setRouteOriginIsUser(true);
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
          speakNavigation(`Navigation started to ${route?.name ?? "your destination"}.`);
        }
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "Location access was denied. Allow it to start live directions.",
          2: "Your location is unavailable right now.",
          3: "Location request timed out. Try again.",
        };
        setIsLocating(false);
        setNavigationError(
          messages[error.code] ?? "Unable to get your location.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    );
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
              (locationError ? (
                <p role="alert">{locationError}</p>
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
            {locationError && (
              <button
                type="button"
                onClick={() => locateUser()}
                disabled={isLocating}
              >
                Retry location
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      className={`app-shell${directionsOpen ? " directions-open" : ""}${route ? " route-active" : ""}${choosingMapDestination ? " map-select-open" : ""}${navigationStarted ? " navigation-active" : ""}${searchOpen ? " search-open" : ""}${choosingHomeLocation ? " home-location-active" : ""}`}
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
        fitRouteBounds={!hasManuallyPannedMap}
        selectingDestination={
          (directionsOpen && choosingMapDestination) || choosingHomeLocation
        }
        satellite={satellite}
        onToggleSatellite={() => setSatellite((value) => !value)}
        userLocation={userLocation}
        zoom={zoom}
        onZoomChange={setZoom}
        locationError={locationError}
        isLocating={isLocating}
        onLocateUser={locateUser}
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
        !directionsOpen &&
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
                  onClick={() => locateUser(true)}
                  disabled={isSavingHomeLocation}
                >
                  {isSavingHomeLocation
                    ? "Getting your location…"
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
          workDestination={workDestination}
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

      {directionsOpen && (
        <DirectionsPicker
          choosingMapDestination={choosingMapDestination}
          addingRouteStop={addingRouteStop}
          routeOriginIsUser={routeOriginIsUser}
          locationError={locationError}
          routeError={displayedRouteError}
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
          onLocateUser={locateUser}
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
