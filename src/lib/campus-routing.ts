export type RouteMode = "auto" | "bicycle" | "pedestrian";

export type RouteOriginKind =
  | "user"
  | "home"
  | "place"
  | "map-pin"
  | "campus-center";

export type DirectionsField = "origin" | "destination";

export type RouteManeuver = {
  instruction: string;
  length: number;
  time: number;
  beginShapeIndex: number;
  endShapeIndex: number;
};

export type CampusRoute = {
  coordinates: [number, number][];
  distanceKm: number;
  durationSeconds: number;
  maneuvers: RouteManeuver[];
};

type ValhallaManeuver = {
  instruction: string;
  length: number;
  time: number;
  begin_shape_index: number;
  end_shape_index: number;
};

type ValhallaResponse = {
  trip?: {
    status?: number;
    status_message?: string;
    summary?: {
      length?: number;
      time?: number;
    };
    legs?: Array<{
      shape?: string;
      maneuvers?: ValhallaManeuver[];
    }>;
  };
};

function decodePolyline6(encoded: string): [number, number][] {
  const coordinates: [number, number][] = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte: number;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    latitude += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    longitude += result & 1 ? ~(result >> 1) : result >> 1;
    coordinates.push([latitude / 1e6, longitude / 1e6]);
  }

  return coordinates;
}

export async function fetchCampusRoute(
  locations: [number, number][],
  mode: RouteMode,
  signal: AbortSignal,
): Promise<CampusRoute> {
  const request = {
    locations: locations.map(([lat, lon]) => ({ lat, lon })),
    costing: mode,
    units: "kilometers",
  };
  const url = `https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify(request))}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    throw new Error(`The routing service returned ${response.status}.`);
  }

  const data = (await response.json()) as ValhallaResponse;
  const trip = data.trip;
  if (
    trip?.status !== 0 ||
    !trip.summary ||
    !Array.isArray(trip.legs) ||
    trip.legs.length === 0
  ) {
    throw new Error(trip?.status_message || "No route was found.");
  }

  const coordinates: [number, number][] = [];
  const maneuvers: RouteManeuver[] = [];
  for (const leg of trip.legs) {
    const legCoordinates = leg.shape ? decodePolyline6(leg.shape) : [];
    const shapeOffset = Math.max(0, coordinates.length - 1);
    coordinates.push(...(coordinates.length ? legCoordinates.slice(1) : legCoordinates));
    maneuvers.push(
      ...(leg.maneuvers ?? []).map((maneuver) => ({
        instruction: maneuver.instruction,
        length: maneuver.length,
        time: maneuver.time,
        beginShapeIndex: maneuver.begin_shape_index + shapeOffset,
        endShapeIndex: maneuver.end_shape_index + shapeOffset,
      })),
    );
  }

  if (
    coordinates.length < 2 ||
    typeof trip.summary.length !== "number" ||
    typeof trip.summary.time !== "number"
  ) {
    throw new Error("The routing service returned incomplete route data.");
  }

  return {
    coordinates,
    distanceKm: trip.summary.length,
    durationSeconds: trip.summary.time,
    maneuvers,
  };
}
