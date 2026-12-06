import { connection, NextResponse } from "next/server";
import { getDatabasePool } from "@/lib/server/database";

type SurveyPointRow = {
  id: string;
  pointNumber: number | null;
  featureIndex: number;
  title: string | null;
  note: string | null;
  reviewStatus: "unreviewed" | "accepted" | "rejected";
  accuracyMeters: number | null;
  elevationMeters: number | null;
  latitude: number;
  longitude: number;
};

type PublishedBuildingRow = {
  id: string;
  name: string;
  description: string | null;
  categoryId: string;
  latitude: number;
  longitude: number;
};

function getSurveyPointCategory(point: Pick<SurveyPointRow, "title" | "note">) {
  const placeName = `${point.title ?? ""} ${point.note ?? ""}`.toLowerCase();

  if (/\b(faculty|faculties|department|school)\b/.test(placeName)) {
    return "faculties";
  }
  if (/\b(library|book ?shop)\b/.test(placeName)) return "libraries";
  if (/\b(ict|computer|lab|innovation)\b/.test(placeName)) return "ict";
  if (/\b(cafeteria|canteen|food|cafe|restaurant)\b/.test(placeName)) {
    return "food";
  }
  return "survey";
}

export async function GET() {
  await connection();

  try {
    const pool = getDatabasePool();
    const [surveyResult, buildingResult] = await Promise.all([
      pool.query<SurveyPointRow>(`
        SELECT
          id::text AS id,
          point_number AS "pointNumber",
          source_feature_index AS "featureIndex",
          NULLIF(BTRIM(title), '') AS title,
          NULLIF(BTRIM(comment), '') AS note,
          review_status AS "reviewStatus",
          accuracy_m AS "accuracyMeters",
          elevation_m AS "elevationMeters",
          ST_Y(location) AS latitude,
          ST_X(location) AS longitude
        FROM survey_points s
        WHERE review_status <> 'rejected'
          AND NOT EXISTS (SELECT 1 FROM buildings b WHERE b.source_survey_point_id = s.id)
        ORDER BY point_number NULLS LAST, source_feature_index
      `),
      pool.query<PublishedBuildingRow>(`
        SELECT
          b.id::text AS id,
          b.name,
          NULLIF(BTRIM(b.description), '') AS description,
          b.category_id AS "categoryId",
          ST_Y(b.location) AS latitude,
          ST_X(b.location) AS longitude
        FROM buildings b
        WHERE b.status = 'published'
        ORDER BY b.name ASC
      `),
    ]);

    const buildings = buildingResult.rows.map((building) => ({
      id: `building-${building.id}`,
      name: building.name,
      subtitle: building.description ?? "Campus location",
      status: "Published campus location",
      category: building.categoryId,
      label: building.name,
      coordinates: [building.latitude, building.longitude] as [number, number],
      pointNumber: null,
      accuracyMeters: null,
      elevationMeters: null,
    }));

    const surveyPoints = surveyResult.rows.map((point) => {
      const pointNumber = point.pointNumber ?? point.featureIndex + 1;
      const name =
        point.title ??
        point.note ??
        `Survey point ${pointNumber}`;

      return {
        id: `survey-${point.id}`,
        name,
        subtitle:
          point.note && point.note !== name
            ? point.note
            : "",
        status:
          point.reviewStatus === "accepted"
            ? "Reviewed survey point"
            : "Unreviewed survey data",
        category: getSurveyPointCategory(point),
        label: name,
        coordinates: [point.latitude, point.longitude] as [number, number],
        pointNumber: point.pointNumber,
        accuracyMeters: point.accuracyMeters,
        elevationMeters: point.elevationMeters,
      };
    });
    const destinations = [...buildings, ...surveyPoints];

    return NextResponse.json(
      { destinations },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("Campus destination loading failed.", error);
    return NextResponse.json(
      { error: "Campus locations could not be loaded from the database." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
