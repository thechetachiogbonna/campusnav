# CampusNav ESUT

CampusNav is a mobile-first campus map and directions experience for Enugu State
University of Science and Technology. It uses Leaflet for the interactive map
and Valhalla/OpenStreetMap for route planning.

## Development

```bash
npm install
Copy-Item .env.example .env.local
npm run db:up
npm run db:migrate
npm run dev
```

Run `npm run lint` and `npm run build` to validate changes.
The local PostGIS database is exposed on port `5433` because `5432` may already
be in use.

## Offline access

CampusNav registers a service worker to cache the app shell and static
same-origin assets. Campus destinations are saved in IndexedDB and saved-place
IDs are stored on the device, so campus search and saved places can still be
used after a successful online visit. Use the profile button on the map to
check status and refresh the saved campus data.

Third-party street/satellite tiles and the Valhalla route service are not cached.
Map imagery and new route calculations therefore require an internet
connection. An already-loaded route may continue using GPS while the page stays
open, but offline route calculation needs a published campus pathway network
and is not implemented yet. The app does not download tiles from public map
providers.

CampusNav accounts use the local PostgreSQL database. The migration command
creates the account and session tables; registered accounts can sign in at
`/login`, and visitors can open `/explore` without registering. Passwords are
stored as scrypt hashes and account sessions are held in secure, HTTP-only
cookies backed by hashed tokens in PostgreSQL.

Set a unique `CAMPUSMAPPER_ADMIN_PASSWORD` (at least 16 characters) and
`CAMPUSMAPPER_SESSION_SECRET` (at least 32 characters) in `.env.local` before
signing into `/admin/campus`. The CampusMapper admin sign-in is separate from
student/visitor accounts.

## CampusMapper foundation

CampusMapper is part of this Next.js app. Its protected Next.js Route Handlers
use parameterized PostgreSQL queries; there is no separate API server. Local
PostGIS configuration and the initial schema migration live in `docker-compose.yml`
and `database/migrations/`.

The initial editor records building points as drafts, supports verification and
publishing, and uses explicit latitude/longitude form fields. Geometry storage
and GeoJSON use longitude before latitude. The schema also defines entrances
and pathways; their editing, import/export, full user roles, and campus routing
integration remain later implementation phases.

### Importing field survey points

The ArcGeek GeoJSON export is stored separately from verified buildings because
its points include facilities and areas, contain some unnamed entries, and have
not yet been reviewed. The `survey_imports` and `survey_points` tables preserve
the original properties, WGS 84 coordinates, elevation, accuracy, sample count,
capture time, UTM metadata, and photo path references. Imported points start as
`unreviewed`; importing does not publish or create building records. The
student map loads non-rejected survey points from this table directly and labels
their review status rather than inventing building categories or access data.

After applying migrations, import a Point FeatureCollection with:

```bash
npm run db:import-geojson -- "C:\path\to\ArcGeek_export.geojson"
```

Imports are deduplicated by the source file's SHA-256 hash. Photo paths in this
export point to files on the collecting Android device; the database preserves
those references but does not contain the image files.

The current environment-password login is a single-admin MVP gate. Replace it
with role-based administrator accounts before exposing CampusMapper to multiple
administrators or deploying it publicly. Production deployments should enforce
rate limits at the trusted edge as well as the app's per-process auth limit.

## Project structure

```text
src/
  app/          Next.js routes, root layout, and global styles
  components/   Map, navigation, destination, and directions UI
  lib/          Campus data, route service, and route formatters
```

`src/app/page.tsx` owns page state and coordinates the UI components.
`src/components/` contains display components, while reusable campus data and
routing utilities live in `src/lib/`.

The `stitch_campusnav_navigation_system/` folder contains the original design
reference assets.
