import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/server/admin-session";
import { getDatabasePool } from "@/lib/server/database";
import {
  parseBuildingInput,
  slugifyBuildingName,
} from "@/lib/server/building-input";

const BUILDING_SELECT = `
  SELECT
    b.id,
    b.name,
    b.slug,
    b.description,
    b.category_id AS "categoryId",
    ST_Y(b.location) AS latitude,
    ST_X(b.location) AS longitude,
    b.status,
    b.verification_status AS "verificationStatus",
    b.created_at AS "createdAt",
    b.updated_at AS "updatedAt"
  FROM buildings b
`;

type RouteContext = { params: Promise<{ id: string }> };

function databaseUnavailable(error: unknown) {
  console.error("CampusMapper building update failed.", error);
  return NextResponse.json(
    { error: "Campus database is unavailable. Start PostGIS and apply its migration." },
    { status: 503 },
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Sign in to CampusMapper." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid building ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const { input, error } = parseBuildingInput(body);
  if (!input) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const slug = slugifyBuildingName(input.name);
  if (!slug) {
    return NextResponse.json({ error: "Building name cannot be converted to a URL slug." }, { status: 400 });
  }

  try {
    const result = await getDatabasePool().query(
      `WITH updated AS (
        UPDATE buildings
        SET
          name = $2,
          slug = $3,
          description = $4,
          category_id = $5,
          location = ST_SetSRID(ST_MakePoint($6, $7), 4326),
          status = $8::varchar,
          verification_status = $9::varchar,
          verified_by = CASE WHEN $9::varchar = 'verified' THEN 'campusmapper-admin' ELSE NULL END,
          published_at = CASE
            WHEN $8::varchar = 'published' THEN COALESCE(published_at, NOW())
            ELSE NULL
          END,
          updated_at = NOW()
        WHERE id = $1::uuid
        RETURNING *
      )
      ${BUILDING_SELECT.replace("FROM buildings b", "FROM updated b")}
      JOIN categories c ON c.id = b.category_id`,
      [
        id,
        input.name,
        slug,
        input.description || null,
        input.categoryId,
        input.longitude,
        input.latitude,
        input.status,
        input.verificationStatus,
      ],
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Building not found." }, { status: 404 });
    }
    return NextResponse.json({ building: result.rows[0] });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "A building with this name already exists." },
        { status: 409 },
      );
    }
    return databaseUnavailable(error);
  }
}

function isUniqueViolation(error: unknown): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}
