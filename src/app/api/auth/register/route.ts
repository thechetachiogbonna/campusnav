import { NextResponse } from "next/server";
import {
  checkAuthRateLimit,
  createCampusAccountAndSession,
  hashAccountPassword,
} from "@/lib/server/campus-auth";

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const retryAfter = checkAuthRateLimit(request, "register");
  if (retryAfter !== null) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(retryAfter),
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Please submit a valid registration form.", 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return jsonError("Please submit a valid registration form.", 400);
  }
  const input = body as Record<string, unknown>;
  const displayName =
    typeof input.displayName === "string" ? input.displayName.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (displayName.length < 2 || displayName.length > 100) {
    return jsonError("Enter a name between 2 and 100 characters.", 400);
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Enter a valid email address.", 400);
  }
  if (password.length < 12 || password.length > 128) {
    return jsonError("Your password must be between 12 and 128 characters.", 400);
  }

  try {
    const passwordHash = await hashAccountPassword(password);
    const account = await createCampusAccountAndSession(
      displayName,
      email,
      passwordHash,
    );
    return NextResponse.json(
      { user: account },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return jsonError("An account with this email already exists. Try signing in.", 409);
    }
    console.error("CampusNav account registration failed.", error);
    return jsonError("Your account could not be created. Please try again.", 500);
  }
}
