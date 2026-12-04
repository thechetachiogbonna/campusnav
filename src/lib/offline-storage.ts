import type { Destination } from "@/lib/campus-data";

const DATABASE_NAME = "campusnav-offline";
const DATABASE_VERSION = 1;
const SNAPSHOT_STORE = "snapshots";
const CAMPUS_SNAPSHOT_KEY = "campus-destinations";
const SAVED_PLACES_KEY = "campusnav.saved-destination-ids.v1";

export type OfflineCampusSnapshot = {
  destinations: Destination[];
  updatedAt: number;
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

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("This browser does not support offline storage."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(SNAPSHOT_STORE)) {
        request.result.createObjectStore(SNAPSHOT_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Offline storage could not be opened."));
  });
}

function waitForTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Offline storage operation failed."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Offline storage operation was cancelled."));
  });
}

export async function readOfflineCampusSnapshot(): Promise<OfflineCampusSnapshot | null> {
  const database = await openDatabase();

  try {
    const transaction = database.transaction(SNAPSHOT_STORE, "readonly");
    const transactionComplete = waitForTransaction(transaction);
    const request = transaction.objectStore(SNAPSHOT_STORE).get(CAMPUS_SNAPSHOT_KEY);
    const requestResult = new Promise<unknown>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(
          request.error ?? new Error("Saved campus locations could not be read."),
        );
    });
    const [value] = await Promise.all([requestResult, transactionComplete]);

    if (value === undefined) return null;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error("Saved campus locations have an invalid format.");
    }

    const snapshot = value as Record<string, unknown>;
    if (
      snapshot.version !== 1 ||
      !Array.isArray(snapshot.destinations) ||
      !snapshot.destinations.every(isDestination) ||
      typeof snapshot.updatedAt !== "number" ||
      !Number.isFinite(snapshot.updatedAt)
    ) {
      throw new Error("Saved campus locations have an invalid format.");
    }

    return {
      destinations: snapshot.destinations,
      updatedAt: snapshot.updatedAt,
    };
  } finally {
    database.close();
  }
}

export async function saveOfflineCampusSnapshot(
  destinations: Destination[],
): Promise<OfflineCampusSnapshot> {
  const database = await openDatabase();
  const snapshot = { destinations, updatedAt: Date.now() };

  try {
    const transaction = database.transaction(SNAPSHOT_STORE, "readwrite");
    const transactionComplete = waitForTransaction(transaction);
    transaction.objectStore(SNAPSHOT_STORE).put({
      key: CAMPUS_SNAPSHOT_KEY,
      version: 1,
      ...snapshot,
    });
    await transactionComplete;
    return snapshot;
  } finally {
    database.close();
  }
}

export function readSavedDestinationIds(): string[] {
  const rawValue = window.localStorage.getItem(SAVED_PLACES_KEY);
  if (rawValue === null) return [];

  let value: unknown;
  try {
    value = JSON.parse(rawValue);
  } catch {
    throw new Error("Saved places could not be read because their data is invalid.");
  }

  if (
    !Array.isArray(value) ||
    !value.every((id) => typeof id === "string")
  ) {
    throw new Error("Saved places could not be read because their data is invalid.");
  }
  return Array.from(new Set(value));
}

export function writeSavedDestinationIds(ids: string[]) {
  window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(Array.from(new Set(ids))));
}
