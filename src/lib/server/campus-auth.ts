import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { getDatabasePool } from "@/lib/server/database";

const SESSION_COOKIE = "campusnav_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;
const SCRYPT_COST = 16_384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const PASSWORD_KEY_LENGTH = 64;

function derivePasswordKey(password: string, salt: Buffer, keyLength: number) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      keyLength,
      {
        N: SCRYPT_COST,
        r: SCRYPT_BLOCK_SIZE,
        p: SCRYPT_PARALLELIZATION,
        maxmem: 64 * 1024 * 1024,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

export type CampusAccount = {
  id: string;
  displayName: string;
  email: string;
};

type CampusAccountRow = {
  id: string;
  display_name: string;
  email: string;
};

function toCampusAccount(row: CampusAccountRow): CampusAccount {
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email,
  };
}

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashAccountPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = await derivePasswordKey(
    password,
    salt,
    PASSWORD_KEY_LENGTH,
  );

  return [
    "scrypt",
    SCRYPT_COST,
    SCRYPT_BLOCK_SIZE,
    SCRYPT_PARALLELIZATION,
    salt.toString("base64url"),
    derivedKey.toString("base64url"),
  ].join("$");
}

export async function verifyAccountPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  const [algorithm, cost, blockSize, parallelization, saltText, keyText, extra] =
    encodedHash.split("$");
  const parameters = [cost, blockSize, parallelization].map(Number);
  if (
    algorithm !== "scrypt" ||
    extra !== undefined ||
    parameters[0] !== SCRYPT_COST ||
    parameters[1] !== SCRYPT_BLOCK_SIZE ||
    parameters[2] !== SCRYPT_PARALLELIZATION ||
    !/^[A-Za-z0-9_-]{20,24}$/.test(saltText ?? "") ||
    !/^[A-Za-z0-9_-]{80,90}$/.test(keyText ?? "")
  ) {
    return false;
  }

  const salt = Buffer.from(saltText, "base64url");
  const expectedKey = Buffer.from(keyText, "base64url");
  if (salt.length !== 16 || expectedKey.length !== PASSWORD_KEY_LENGTH) {
    return false;
  }

  const actualKey = await derivePasswordKey(password, salt, expectedKey.length);
  return timingSafeEqual(actualKey, expectedKey);
}

async function setCampusAccountSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function createCampusAccountAndSession(
  displayName: string,
  email: string,
  passwordHash: string,
): Promise<CampusAccount> {
  const pool = getDatabasePool();
  const client = await pool.connect();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);

  try {
    await client.query("BEGIN");
    const result = await client.query<CampusAccountRow>(
      `INSERT INTO campusnav_users (display_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id::text, display_name, email`,
      [displayName, email, passwordHash],
    );
    const account = toCampusAccount(result.rows[0]);
    await client.query("DELETE FROM campusnav_sessions WHERE expires_at <= NOW()");
    await client.query(
      `INSERT INTO campusnav_sessions (token_hash, user_id, expires_at)
       VALUES ($1, $2, $3)`,
      [hashSessionToken(token), account.id, expiresAt],
    );
    await client.query("COMMIT");
    await setCampusAccountSessionCookie(token);
    return account;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getCampusAccountByEmail(email: string) {
  const result = await getDatabasePool().query<
    CampusAccountRow & { password_hash: string }
  >(
    `SELECT id::text, display_name, email, password_hash
     FROM campusnav_users
     WHERE email = $1`,
    [email],
  );
  return result.rows[0] ?? null;
}

export async function createCampusAccountSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);
  const pool = getDatabasePool();
  await pool.query("DELETE FROM campusnav_sessions WHERE expires_at <= NOW()");
  await pool.query(
    `INSERT INTO campusnav_sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [hashSessionToken(token), userId, expiresAt],
  );

  await setCampusAccountSessionCookie(token);
}

export async function getCurrentCampusAccount(): Promise<CampusAccount | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{40,50}$/.test(token)) return null;

  const result = await getDatabasePool().query<CampusAccountRow>(
    `SELECT users.id::text, users.display_name, users.email
     FROM campusnav_sessions AS sessions
     JOIN campusnav_users AS users ON users.id = sessions.user_id
     WHERE sessions.token_hash = $1 AND sessions.expires_at > NOW()`,
    [hashSessionToken(token)],
  );
  return result.rows[0] ? toCampusAccount(result.rows[0]) : null;
}

export async function clearCampusAccountSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  try {
    if (token && /^[A-Za-z0-9_-]{40,50}$/.test(token)) {
      await getDatabasePool().query(
        "DELETE FROM campusnav_sessions WHERE token_hash = $1",
        [hashSessionToken(token)],
      );
    }
  } finally {
    cookieStore.delete(SESSION_COOKIE);
  }
}

const requestAttempts = new Map<string, { count: number; resetAt: number }>();
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 10;
const MAX_TRACKED_ADDRESSES = 5_000;
let lastRateLimitCleanupAt = 0;

export function checkAuthRateLimit(request: Request, action: string) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const address =
    forwardedFor?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const key = `${action}:${address.slice(0, 100)}`;
  const now = Date.now();

  if (now - lastRateLimitCleanupAt >= 60_000) {
    for (const [attemptKey, attempt] of requestAttempts) {
      if (attempt.resetAt <= now) requestAttempts.delete(attemptKey);
    }
    lastRateLimitCleanupAt = now;
  }

  const current = requestAttempts.get(key);
  if (!current || current.resetAt <= now) {
    if (requestAttempts.size >= MAX_TRACKED_ADDRESSES) {
      const oldestKey = requestAttempts.keys().next().value;
      if (oldestKey) requestAttempts.delete(oldestKey);
    }
    requestAttempts.set(key, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
    return null;
  }
  if (current.count >= MAX_ATTEMPTS_PER_WINDOW) {
    return Math.max(1, Math.ceil((current.resetAt - now) / 1000));
  }

  current.count += 1;
  return null;
}
