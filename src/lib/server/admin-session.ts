import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "campusmapper_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

function getAdminConfig() {
  const password = process.env.CAMPUSMAPPER_ADMIN_PASSWORD;
  const secret = process.env.CAMPUSMAPPER_SESSION_SECRET;
  if (!password || password.length < 16 || !secret || secret.length < 32) {
    return null;
  }

  return { password, secret };
}

function safeStringEqual(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export function isAdminLoginConfigured() {
  return getAdminConfig() !== null;
}

export function isValidAdminPassword(password: string) {
  const config = getAdminConfig();
  return config !== null && safeStringEqual(password, config.password);
}

export async function createAdminSession() {
  const config = getAdminConfig();
  if (!config) {
    throw new Error("CampusMapper admin credentials are not configured.");
  }

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const payload = String(expiresAt);
  const signature = createHmac("sha256", config.secret)
    .update(payload)
    .digest("base64url");

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, `${payload}.${signature}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function hasAdminSession() {
  const config = getAdminConfig();
  if (!config) return false;

  const cookie = (await cookies()).get(COOKIE_NAME)?.value;
  if (!cookie) return false;

  const separator = cookie.indexOf(".");
  if (separator < 0) return false;

  const payload = cookie.slice(0, separator);
  const signature = cookie.slice(separator + 1);
  if (!/^\d+$/.test(payload) || Number(payload) <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = createHmac("sha256", config.secret)
    .update(payload)
    .digest("base64url");
  return safeStringEqual(signature, expected);
}
