import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getCurrentCampusAccount } from "@/lib/server/campus-auth";

export async function GET() {
  await connection();

  try {
    const user = await getCurrentCampusAccount();
    return NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("CampusNav account session lookup failed.", error);
    return NextResponse.json(
      { error: "Your account session could not be checked." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
