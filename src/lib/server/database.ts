import { Pool } from "pg";

const globalForDatabase = globalThis as typeof globalThis & {
  campusNavPool?: Pool;
};

export function getDatabasePool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalForDatabase.campusNavPool) {
    globalForDatabase.campusNavPool = new Pool({ connectionString });
  }

  return globalForDatabase.campusNavPool;
}
