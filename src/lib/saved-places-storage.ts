const SAVED_PLACES_KEY = "campusnav.saved-destination-ids.v1";

export function readSavedDestinationIds(): string[] {
  const rawValue = window.localStorage.getItem(SAVED_PLACES_KEY);
  if (rawValue === null) return [];

  let value: unknown;
  try {
    value = JSON.parse(rawValue);
  } catch {
    throw new Error("Saved places could not be read because their data is invalid.");
  }

  if (!Array.isArray(value) || !value.every((id) => typeof id === "string")) {
    throw new Error("Saved places could not be read because their data is invalid.");
  }
  return Array.from(new Set(value));
}

export function writeSavedDestinationIds(ids: string[]) {
  window.localStorage.setItem(
    SAVED_PLACES_KEY,
    JSON.stringify(Array.from(new Set(ids))),
  );
}
