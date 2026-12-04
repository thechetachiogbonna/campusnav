import { NextResponse } from "next/server";
import {
  checkAuthRateLimit,
  createCampusAccountSession,
  getCampusAccountByEmail,
  verifyAccountPassword,
} from "@/lib/server/campus-auth";

export async function POST(request: Request) {
  const retryAfter = checkAuthRateLimit(request, "login");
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
    return NextResponse.json(
      { error: "Please submit a valid sign-in form." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Please submit a valid sign-in form." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const input = body as Record<string, unknown>;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length === 0 ||
    password.length > 128
  ) {
    return NextResponse.json(
      { error: "Email or password is incorrect." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const account = await getCampusAccountByEmail(email);
    const passwordMatches = account
      ? await verifyAccountPassword(password, account.password_hash)
      : await verifyAccountPassword(
          password,
          "scrypt$16384$8$1$MDEyMzQ1Njc4OWFiY2RlZg$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        );

    if (!account || !passwordMatches) {
      return NextResponse.json(
        { error: "Email or password is incorrect." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    await createCampusAccountSession(account.id);
    return NextResponse.json(
      {
        user: {
          id: account.id,
          displayName: account.display_name,
          email: account.email,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("CampusNav sign-in failed.", error);
    return NextResponse.json(
      { error: "CampusNav could not sign you in. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
