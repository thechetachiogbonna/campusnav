# CampusNav ESUT

CampusNav is a web app for finding places and planning journeys around Enugu
State University of Science and Technology (ESUT). It includes a visitor-facing
campus map and a password-protected CampusMapper page for maintaining building
records.

## What the app offers

### Campus map and directions

- Browse ESUT destinations on an interactive street or satellite map.
- Search campus places, browse by category, and view destination details.
- Save favorite places and use a saved campus place or map location as Home.
- Find your current position using the browser's location permission.
- Plan multi-stop driving, cycling, or walking routes, view route steps, and
  follow live GPS guidance with optional spoken instructions.
- Use the Explore, Search, and Saved sections to navigate the map experience.

Saved places, recent destinations, and Home preferences are stored in the
current browser; they are not synced to an account.

### CampusMapper

The private `/admin/campus` page lets the configured administrator add and edit
building records, choose their map coordinates, assign a category, set
verification and publication status, and review the current building list.
Only buildings marked both **verified** and **published** appear as building
destinations on the public campus map.

CampusMapper currently uses one password configured for the app, not individual
administrator accounts. The database schema also includes entrances and
pathways, but the admin interface does not currently edit them.

## Data and external services

- PostgreSQL with PostGIS stores categories, buildings, and survey-point data.
- The campus map loads street tiles from OpenStreetMap, with CARTO street tiles
  as a fallback; satellite imagery is provided by Esri.
- Routes are requested from the public Valhalla service using OpenStreetMap
  routing data. The selected route locations are sent to that service.
- The map displays published, verified buildings and non-rejected survey points
  present in the database. The migrations create the schema but do not include
  a campus destination dataset.
- A database connection is required to load campus destinations and use
  CampusMapper.

Map tiles and route calculation require an internet connection. This project
does not currently provide offline maps or offline route planning. Transit
routing, student/visitor accounts, and editing or reviewing survey points are
not currently available in the UI.

## Requirements

- Node.js 20.9 or later
- npm
- Docker with Docker Compose, for the local PostGIS database

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from `.env.example`. Set unique values for
   `CAMPUSMAPPER_ADMIN_PASSWORD` (at least 16 characters) and
   `CAMPUSMAPPER_SESSION_SECRET` (at least 32 characters). Keep these secrets
   private.

3. Start PostGIS and apply the database migrations:

   ```bash
   npm run db:up
   npm run db:migrate
   ```

   The local database is exposed on port `5433` to avoid conflicts with a
   PostgreSQL server on the default port `5432`.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`. The landing page links to the campus map;
   CampusMapper is available at `http://localhost:3000/admin/campus`.

The database starts with the schema and destination categories, but no campus
buildings are seeded. Add building records in CampusMapper and mark trusted
records verified and published for them to appear on the public map. The map
also reads non-rejected survey points if such records are already present in
the database.

## Other commands

```bash
npm run lint
npm run build
npm start
```

`npm start` serves the production build after `npm run build`.

## Project structure

```text
src/
  app/                      Next.js pages, API routes, and shared layout
  components/               Landing page, map, search, destinations, and directions UI
  database/migrations/      PostGIS schema migrations
  lib/                      Campus data, routing, and server-side helpers
scripts/
  migrate.mjs               Applies pending database migrations
```
