"use client";

import useSWR from "swr";
import type { Destination } from "@/lib/campus-data";
import type { UserMapLocation } from "@/components/campus-map";

type OverpassElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

async function fetchNearbyPlaces([, latitude, longitude]: [string, number, number]): Promise<Destination[]> {
  const query = `[out:json][timeout:20];(nwr(around:1000,${latitude},${longitude})[name][amenity];nwr(around:1000,${latitude},${longitude})[name][shop];nwr(around:1000,${latitude},${longitude})[name][tourism];nwr(around:1000,${latitude},${longitude})[name][leisure];nwr(around:1000,${latitude},${longitude})[name][healthcare];);out center 150;`;
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error("Nearby places are temporarily unavailable.");
  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || !("elements" in body) || !Array.isArray(body.elements)) {
    throw new Error("Nearby places could not be read.");
  }

  return (body.elements as OverpassElement[]).flatMap((element): Destination[] => {
    const name = typeof element.tags?.name === "string" ? element.tags.name.trim().slice(0, 160) : "";
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    if (!name || !["node", "way", "relation"].includes(element.type ?? "") || !Number.isSafeInteger(element.id) || typeof lat !== "number" || !Number.isFinite(lat) || lat < -90 || lat > 90 || typeof lon !== "number" || !Number.isFinite(lon) || lon < -180 || lon > 180) return [];
    const kind = element.tags?.amenity ?? element.tags?.shop ?? element.tags?.tourism ?? element.tags?.leisure ?? element.tags?.healthcare ?? "place";
    const label = kind.replace(/_/g, " ").slice(0, 80);
    return [{ id: `osm-${element.type}-${element.id}`, name, subtitle: `${label.charAt(0).toUpperCase()}${label.slice(1)} · OpenStreetMap`, status: "OpenStreetMap place", category: "nearby", label: name, coordinates: [lat, lon], pointNumber: null, accuracyMeters: null, elevationMeters: null }];
  }).slice(0, 100);
}

export function useNearbyPlaces(location: UserMapLocation | null, enabled: boolean) {
  const latitude = location ? Math.round(location.coordinates[0] * 500) / 500 : null;
  const longitude = location ? Math.round(location.coordinates[1] * 500) / 500 : null;
  return useSWR(
    enabled && latitude !== null && longitude !== null ? ["nearby-osm", latitude, longitude] as [string, number, number] : null,
    fetchNearbyPlaces,
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false, dedupingInterval: 60000 },
  );
}
