import { NextResponse } from "next/server";
import {
  clearAdminSession,
  createAdminSession,
  hasAdminSession,
  isAdminLoginConfigured,
  isValidAdminPassword,
} from "@/lib/server/admin-session";

export async function GET() {
  const authenticated = await hasAdminSession();
  return NextResponse.json({ authenticated }, { status: authenticated ? 200 : 401 });
}

export async function POST(request: Request) {
  if (!isAdminLoginConfigured()) {
    return NextResponse.json(
      { error: "Set CAMPUSMAPPER_ADMIN_PASSWORD and CAMPUSMAPPER_SESSION_SECRET." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("password" in body) ||
    typeof body.password !== "string"
  ) {
    return NextResponse.json({ error: "Enter the CampusMapper admin password." }, { status: 400 });
  }

  if (!isValidAdminPassword(body.password)) {
    return NextResponse.json({ error: "The admin password is incorrect." }, { status: 401 });
  }

  await createAdminSession();
  return NextResponse.json({ authenticated: true });
}

export async function DELETE() {
  await clearAdminSession();
  return NextResponse.json({ authenticated: false });
}
