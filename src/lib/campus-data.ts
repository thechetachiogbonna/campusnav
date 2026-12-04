import type { RouteMode } from "./campus-routing";

export type Destination = {
  id: string;
  name: string;
  subtitle: string;
  status: string;
  category: string;
  label: string;
  coordinates: [number, number];
  pointNumber: number | null;
  accuracyMeters: number | null;
  elevationMeters: number | null;
};

export function isDestination(value: unknown): value is Destination {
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

export function isSurveyDestination(
  destination: Pick<Destination, "status">,
) {
  return destination.status.toLowerCase().includes("survey");
}

export function getDestinationDisplaySubtitle(
  destination: Pick<Destination, "status" | "subtitle">,
) {
  if (
    isSurveyDestination(destination) &&
    /^GPS survey point \d+$/i.test(destination.subtitle.trim())
  ) {
    return "";
  }
  return destination.subtitle;
}

export const categories = [
  { id: "faculties", label: "Faculties", icon: "school" },
  { id: "libraries", label: "Libraries", icon: "library" },
  { id: "ict", label: "ICT & Labs", icon: "devices" },
  { id: "food", label: "Cafeterias", icon: "cafe" },
];

export type RouteChoice = {
  id: RouteMode | "transit";
  label: string;
  icon: string;
  disabled?: boolean;
};

export const routeChoices: RouteChoice[] = [
  { id: "auto", label: "Drive", icon: "car" },
  { id: "bicycle", label: "Bike", icon: "bicycle" },
  { id: "transit", label: "Transit", icon: "transit", disabled: true },
  { id: "pedestrian", label: "Walk", icon: "walk" },
];
