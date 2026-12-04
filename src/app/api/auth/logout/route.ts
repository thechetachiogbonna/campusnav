import { NextResponse } from "next/server";
import { clearCampusAccountSession } from "@/lib/server/campus-auth";

export async function POST() {
  try {
    await clearCampusAccountSession();
    return NextResponse.json(
      { authenticated: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("CampusNav account sign-out failed.", error);
    return NextResponse.json(
      { error: "You could not be signed out. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
