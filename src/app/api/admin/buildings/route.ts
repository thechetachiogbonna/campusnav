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

function unauthenticated() {
  return NextResponse.json({ error: "Sign in to CampusMapper." }, { status: 401 });
}

function databaseUnavailable(error: unknown, operation: string) {
  console.error(`CampusMapper ${operation} failed.`, error);
  return NextResponse.json(
    { error: "Campus database is unavailable. Start PostGIS and apply its migration." },
    { status: 503 },
  );
}

export async function GET() {
  if (!(await hasAdminSession())) return unauthenticated();

  try {
    const result = await getDatabasePool().query(
      `${BUILDING_SELECT} ORDER BY b.updated_at DESC, b.name ASC`,
    );
    return NextResponse.json({ buildings: result.rows });
  } catch (error: unknown) {
    return databaseUnavailable(error, "building list");
  }
}

export async function POST(request: Request) {
  if (!(await hasAdminSession())) return unauthenticated();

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
      `WITH inserted AS (
        INSERT INTO buildings (
        name, slug, description, category_id, location, status,
        verification_status, verified_by, published_at
        )
        VALUES (
          $1, $2, $3, $4,
          ST_SetSRID(ST_MakePoint($5, $6), 4326),
        $7::varchar,
        $8::varchar,
        CASE WHEN $8::varchar = 'verified' THEN 'campusmapper-admin' ELSE NULL END,
        CASE WHEN $7::varchar = 'published' THEN NOW() ELSE NULL END
        )
        RETURNING *
      )
      ${BUILDING_SELECT.replace("FROM buildings b", "FROM inserted b")}
      JOIN categories c ON c.id = b.category_id`,
      [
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
    return NextResponse.json({ building: result.rows[0] }, { status: 201 });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "A building with this name already exists. Edit the existing record instead." },
        { status: 409 },
      );
    }
    return databaseUnavailable(error, "building creation");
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
