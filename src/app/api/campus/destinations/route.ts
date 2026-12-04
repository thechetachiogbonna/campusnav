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

export async function GET() {
  await connection();

  try {
    const result = await getDatabasePool().query<SurveyPointRow>(`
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
      FROM survey_points
      WHERE review_status <> 'rejected'
      ORDER BY point_number NULLS LAST, source_feature_index
    `);

    const destinations = result.rows.map((point) => {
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
            : `GPS survey point ${pointNumber}`,
        status:
          point.reviewStatus === "accepted"
            ? "Reviewed survey point"
            : "Unreviewed survey data",
        category: "survey",
        label: name,
        coordinates: [point.latitude, point.longitude] as [number, number],
        pointNumber: point.pointNumber,
        accuracyMeters: point.accuracyMeters,
        elevationMeters: point.elevationMeters,
      };
    });

    return NextResponse.json(
      { destinations },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("Campus destination loading failed.", error);
    return NextResponse.json(
      { error: "Campus survey data could not be loaded from the database." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
