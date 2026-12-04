const CATEGORY_IDS = new Set([
  "faculties",
  "libraries",
  "ict",
  "food",
  "administration",
  "accommodation",
  "other",
]);

const BUILDING_STATUSES = new Set([
  "draft",
  "pending",
  "published",
  "archived",
]);

const VERIFICATION_STATUSES = new Set([
  "unverified",
  "verified",
  "rejected",
]);

export type BuildingInput = {
  name: string;
  description: string;
  categoryId: string;
  latitude: number;
  longitude: number;
  status: "draft" | "pending" | "published" | "archived";
  verificationStatus: "unverified" | "verified" | "rejected";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseBuildingInput(value: unknown): {
  input?: BuildingInput;
  error?: string;
} {
  if (!isRecord(value)) return { error: "Building details must be an object." };

  const { name, description, categoryId, latitude, longitude } = value;
  const status = value.status ?? "draft";
  const verificationStatus = value.verificationStatus ?? "unverified";

  if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 200) {
    return { error: "Enter a building name of 1 to 200 characters." };
  }
  if (typeof description !== "string" || description.length > 5000) {
    return { error: "Description must be 5,000 characters or fewer." };
  }
  if (typeof categoryId !== "string" || !CATEGORY_IDS.has(categoryId)) {
    return { error: "Choose a valid campus category." };
  }
  if (
    typeof latitude !== "number" ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    typeof longitude !== "number" ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return { error: "Enter valid latitude and longitude coordinates." };
  }
  if (typeof status !== "string" || !BUILDING_STATUSES.has(status)) {
    return { error: "Choose a valid publication status." };
  }
  if (
    typeof verificationStatus !== "string" ||
    !VERIFICATION_STATUSES.has(verificationStatus)
  ) {
    return { error: "Choose a valid verification status." };
  }
  if (status === "published" && verificationStatus !== "verified") {
    return { error: "Only verified buildings can be published." };
  }

  return {
    input: {
      name: name.trim(),
      description: description.trim(),
      categoryId,
      latitude,
      longitude,
      status: status as BuildingInput["status"],
      verificationStatus: verificationStatus as BuildingInput["verificationStatus"],
    },
  };
}

export function slugifyBuildingName(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 220);
}
