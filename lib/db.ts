import { Client } from "pg"

/**
 * Validates and normalizes a PostgreSQL connection string (server-only).
 * Never log the returned value.
 */
export function normalizeDatabaseUrl(raw: string): string {
  const s = raw.trim()
  if (!s) {
    throw new Error("databaseUrl is required")
  }
  if (!/^postgres(ql)?:\/\//i.test(s)) {
    throw new Error(
      "databaseUrl must start with postgres:// or postgresql://"
    )
  }
  return s
}

/**
 * Runs a callback with a dedicated Client (one connection per request).
 * Suitable for arbitrary user-supplied database URLs.
 */
export async function withPgClient<T>(
  databaseUrl: string,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const connectionString = normalizeDatabaseUrl(databaseUrl)
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 15_000,
  })
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}
