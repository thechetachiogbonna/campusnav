import { NextResponse, type NextRequest } from "next/server";

const VISITED_COOKIE = "campusnav_visited";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function proxy(request: NextRequest) {
  if (request.cookies.has(VISITED_COOKIE)) {
    return NextResponse.redirect(new URL("/explore", request.url));
  }

  const response = NextResponse.next();
  response.cookies.set(VISITED_COOKIE, "1", {
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
  });
  return response;
}

export const config = {
  matcher: "/",
};
