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
