"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import AdminSurveyPoints from "@/components/admin-survey-points";
import CampusMap, {
  ESUT_CAMPUS_CENTER,
  type CampusMapDestination,
} from "@/components/campus-map";
import { categories, type Destination } from "@/lib/campus-data";
import "./campusmapper.css";

type BuildingStatus = "draft" | "pending" | "published" | "archived";
type VerificationStatus = "unverified" | "verified" | "rejected";

type CampusBuilding = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  categoryId: string;
  latitude: number;
  longitude: number;
  status: BuildingStatus;
  verificationStatus: VerificationStatus;
  createdAt: string;
  updatedAt: string;
};

type BuildingForm = {
  name: string;
  description: string;
  categoryId: string;
  latitude: string;
  longitude: string;
  status: BuildingStatus;
  verificationStatus: VerificationStatus;
};

const EMPTY_FORM: BuildingForm = {
  name: "",
  description: "",
  categoryId: "faculties",
  latitude: "",
  longitude: "",
  status: "draft",
  verificationStatus: "unverified",
};

const ignoreMapCenterChange = () => {};
const ignoreMapZoomChange = () => {};
const ignoreMapInteraction = () => {};

function isCampusBuilding(value: unknown): value is CampusBuilding {
  if (typeof value !== "object" || value === null) return false;
  const building = value as Record<string, unknown>;
  return (
    typeof building.id === "string" &&
    typeof building.name === "string" &&
    typeof building.slug === "string" &&
    (typeof building.description === "string" || building.description === null) &&
    typeof building.categoryId === "string" &&
    typeof building.latitude === "number" &&
    typeof building.longitude === "number" &&
    (building.status === "draft" ||
      building.status === "pending" ||
      building.status === "published" ||
      building.status === "archived") &&
    (building.verificationStatus === "unverified" ||
      building.verificationStatus === "verified" ||
      building.verificationStatus === "rejected") &&
    typeof building.createdAt === "string" &&
    typeof building.updatedAt === "string"
  );
}

function getErrorMessage(body: unknown, fallback: string) {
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

async function fetchSurveyPoints(url: string): Promise<Destination[]> {
  const response = await fetch(url, { cache: "no-store" });
  const body: unknown = await response.json();
  if (!response.ok) {
    throw new Error(getErrorMessage(body, "Could not load survey points."));
  }
  if (typeof body !== "object" || body === null || !("destinations" in body) || !Array.isArray(body.destinations)) {
    throw new Error("The survey data response was not in the expected format.");
  }
  return body.destinations as Destination[];
}

export default function CampusMapperPage() {
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [buildings, setBuildings] = useState<CampusBuilding[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BuildingForm>(EMPTY_FORM);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>(ESUT_CAMPUS_CENTER);
  const [mapZoom, setMapZoom] = useState(16);
  const [selectedSurveyId, setSelectedSurveyId] = useState<string | null>(null);
  const { data: surveyPoints = [], error: surveyError, isLoading: surveyLoading, mutate: refreshSurveyPoints } = useSWR<Destination[], Error>(
    authenticated ? "/api/campus/destinations" : null,
    fetchSurveyPoints,
  );

  const mapDestinations = useMemo<CampusMapDestination[]>(
    () => [
      ...buildings.map((building) => ({
        id: building.id,
        name: building.name,
        label: building.name,
        coordinates: [building.latitude, building.longitude] as [number, number],
      })),
      ...surveyPoints.map((point) => ({ ...point, markerType: "survey" as const })),
    ],
    [buildings, surveyPoints],
  );

  const loadBuildings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/buildings", {
        cache: "no-store",
      });
      const body: unknown = await response.json();
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) {
        throw new Error(getErrorMessage(body, "Could not load campus buildings."));
      }
      if (
        typeof body !== "object" ||
        body === null ||
        !("buildings" in body) ||
        !Array.isArray(body.buildings) ||
        !body.buildings.every(isCampusBuilding)
      ) {
        throw new Error("The campus data response was not in the expected format.");
      }
      setBuildings(body.buildings);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load campus buildings.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      try {
        const response = await fetch("/api/admin/session", {
          cache: "no-store",
        });
        if (response.status === 401) return;
        const body: unknown = await response.json();
        if (!response.ok) {
          throw new Error(getErrorMessage(body, "Could not check the admin session."));
        }
        if (cancelled) return;
        setAuthenticated(true);
        await loadBuildings();
      } catch (sessionError: unknown) {
        if (!cancelled) {
          setError(
            sessionError instanceof Error
              ? sessionError.message
              : "Could not check the admin session.",
          );
        }
      } finally {
        if (!cancelled) setSessionChecked(true);
      }
    }

    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [loadBuildings]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getErrorMessage(body, "Could not sign in."));
      }
      setAuthenticated(true);
      setPassword("");
      await loadBuildings();
    } catch (signInError: unknown) {
      setError(
        signInError instanceof Error ? signInError.message : "Could not sign in.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function signOut() {
    setError(null);
    try {
      const response = await fetch("/api/admin/session", { method: "DELETE" });
      if (!response.ok) {
        throw new Error("Could not end the CampusMapper session.");
      }
      setAuthenticated(false);
      setBuildings([]);
      resetForm();
    } catch (signOutError: unknown) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Could not end the CampusMapper session.",
      );
    }
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setNotice(null);
  }

  function updateForm<K extends keyof BuildingForm>(
    key: K,
    value: BuildingForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice(null);
  }

  function selectMapCoordinates(coordinates: [number, number]) {
    updateForm("latitude", coordinates[0].toFixed(7));
    updateForm("longitude", coordinates[1].toFixed(7));
    setNotice("Map coordinates selected. Confirm the building location before saving.");
  }

  function selectSurveyPoint(point: Destination) {
    setSelectedSurveyId(point.id);
    setMapCenter([point.coordinates[0], point.coordinates[1]]);
    setMapZoom(18);
    setNotice(`${point.name} selected on the map. Survey points are separate from building records.`);
    setError(null);
  }

  function selectMapDestination(destination: CampusMapDestination) {
    const surveyPoint = surveyPoints.find((point) => point.id === destination.id);
    if (surveyPoint) {
      selectSurveyPoint(surveyPoint);
      return;
    }
    selectBuilding(destination);
  }

  function selectBuilding(destination: CampusMapDestination) {
    setSelectedSurveyId(null);
    const building = buildings.find((item) => item.id === destination.id);
    if (!building) return;
    setEditingId(building.id);
    setForm({
      name: building.name,
      description: building.description ?? "",
      categoryId: building.categoryId,
      latitude: String(building.latitude),
      longitude: String(building.longitude),
      status: building.status,
      verificationStatus: building.verificationStatus,
    });
    setNotice(`Editing ${building.name}.`);
    setError(null);
  }

  async function saveBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!form.latitude.trim() || !form.longitude.trim()) {
      setError("Click the map to set the building location before saving.");
      return;
    }

    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError("Latitude and longitude must be valid numbers.");
      return;
    }

    const payload = {
      ...form,
      latitude,
      longitude,
    };

    setIsSaving(true);
    try {
      const response = await fetch(
        editingId
          ? `/api/admin/buildings/${encodeURIComponent(editingId)}`
          : "/api/admin/buildings",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getErrorMessage(body, "Could not save this building."));
      }

      setNotice(editingId ? "Building updated." : "Building created.");
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadBuildings();
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save this building.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  const publishedCount = buildings.filter((building) => building.status === "published").length;
  const draftCount = buildings.filter((building) => building.status === "draft").length;

  if (!sessionChecked) {
    return <main className="campusmapper-page"><p className="campusmapper-loading">Checking CampusMapper access…</p></main>;
  }

  if (!authenticated) {
    return (
      <main className="campusmapper-login-page">
        <form className="campusmapper-login-card" onSubmit={signIn}>
          <span className="campusmapper-eyebrow">ESUT CAMPUS DATA</span>
          <h1>CampusMapper</h1>
          <p>Sign in with the admin password configured for this Next.js app.</p>
          {error && <p className="campusmapper-error" role="alert">{error}</p>}
          <label>
            Admin password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={isSaving}>
            {isSaving ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="campusmapper-page">
      <header className="campusmapper-header">
        <div>
          <span className="campusmapper-eyebrow">PRIVATE ESUT MAP DATA</span>
          <h1>CampusMapper</h1>
          <p>Capture and verify campus buildings before publishing them.</p>
        </div>
        <button className="campusmapper-secondary-button" onClick={signOut}>Sign out</button>
      </header>

      <section className="campusmapper-stats" aria-label="Campus data summary">
        <div><strong>{buildings.length}</strong><span>Buildings</span></div>
        <div><strong>{publishedCount}</strong><span>Published</span></div>
        <div><strong>{draftCount}</strong><span>Drafts</span></div>
      </section>

      {error && <p className="campusmapper-error" role="alert">{error}</p>}
      {notice && <p className="campusmapper-notice" role="status">{notice}</p>}

      <div className="campusmapper-workspace">
        <section className="campusmapper-map-section">
          <div className="campusmapper-section-heading">
            <div>
              <h2>Campus map</h2>
              <p>Click a building marker to edit, a blue survey marker to inspect, or the map to place a point.</p>
            </div>
            <span className="campusmapper-coordinate-order">Map clicks are latitude, longitude</span>
          </div>
          <div className="campusmapper-map-stage">
            <CampusMap
              center={mapCenter}
              destinations={mapDestinations}
              onSelect={selectMapDestination}
              onMapClick={selectMapCoordinates}
              onMapInteraction={ignoreMapInteraction}
              onMapCenterChange={ignoreMapCenterChange}
              onMapZoomChange={ignoreMapZoomChange}
              routeCoordinates={null}
              fitRouteBounds={false}
              selectingDestination={false}
              satellite={false}
              userLocation={null}
              zoom={mapZoom}
            />
          </div>
          <AdminSurveyPoints
            points={surveyPoints}
            selectedId={selectedSurveyId}
            isLoading={surveyLoading}
            error={surveyError}
            onSelect={selectSurveyPoint}
            onRetry={() => { void refreshSurveyPoints(); }}
          />
        </section>

        <section className="campusmapper-form-section">
          <div className="campusmapper-section-heading">
            <div>
              <h2>{editingId ? "Edit building" : "Add a building"}</h2>
              <p>Record the building centre separately from its entrances.</p>
            </div>
            {editingId && (
              <button className="campusmapper-text-button" type="button" onClick={resetForm}>
                New building
              </button>
            )}
          </div>

          <form className="campusmapper-building-form" onSubmit={saveBuilding}>
            <label>
              Building name
              <input
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                maxLength={200}
                required
              />
            </label>
            <label>
              Category
              <select
                value={form.categoryId}
                onChange={(event) => updateForm("categoryId", event.target.value)}
              >
                {categories.map((category) => (
                  <option value={category.id} key={category.id}>{category.label}</option>
                ))}
                <option value="administration">Administration</option>
                <option value="accommodation">Accommodation</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label>
              Description
              <textarea
                value={form.description}
                onChange={(event) => updateForm("description", event.target.value)}
                maxLength={5000}
                rows={3}
              />
            </label>
            <div className="campusmapper-coordinate-fields">
              <label>
                Latitude
                <input
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(event) => updateForm("latitude", event.target.value)}
                  required
                />
              </label>
              <label>
                Longitude
                <input
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(event) => updateForm("longitude", event.target.value)}
                  required
                />
              </label>
            </div>
            <div className="campusmapper-coordinate-hint">
              GeoJSON exports use [longitude, latitude]. This form labels each value explicitly.
            </div>
            <div className="campusmapper-coordinate-fields">
              <label>
                Verification
                <select
                  value={form.verificationStatus}
                  onChange={(event) =>
                    updateForm("verificationStatus", event.target.value as VerificationStatus)
                  }
                >
                  <option value="unverified">Unverified</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              <label>
                Publication
                <select
                  value={form.status}
                  onChange={(event) => updateForm("status", event.target.value as BuildingStatus)}
                >
                  <option value="draft">Draft</option>
                  <option value="pending">Pending review</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
            </div>
            <p className="campusmapper-publish-hint">
              A building must be marked verified before it can be published.
            </p>
            <button type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving…"
                : editingId
                  ? "Save changes"
                  : form.status === "published"
                    ? "Publish building"
                    : "Save building"}
            </button>
          </form>
        </section>
      </div>

      <section className="campusmapper-records-section">
        <div className="campusmapper-section-heading">
          <div>
            <h2>Building records</h2>
            <p>{isLoading ? "Refreshing records…" : "Select a record to edit it on the map."}</p>
          </div>
        </div>
        {buildings.length === 0 && !isLoading ? (
          <p className="campusmapper-empty-state">No campus buildings have been recorded yet.</p>
        ) : (
          <div className="campusmapper-record-list">
            {buildings.map((building) => (
              <button
                className="campusmapper-record"
                key={building.id}
                onClick={() =>
                  selectBuilding({
                    id: building.id,
                    name: building.name,
                    label: building.name,
                    coordinates: [building.latitude, building.longitude],
                  })
                }
              >
                <span className="campusmapper-record-name">
                  <strong>{building.name}</strong>
                  <small>{building.latitude.toFixed(5)}, {building.longitude.toFixed(5)}</small>
                </span>
                <span className={`campusmapper-badge campusmapper-status-${building.status}`}>
                  {building.status}
                </span>
                <span className="campusmapper-verification">{building.verificationStatus}</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
