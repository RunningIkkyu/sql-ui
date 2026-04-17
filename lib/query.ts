import type { Client, QueryResult } from "pg"

import { withPgClient } from "@/lib/db"

const DEFAULT_QUERY_TIMEOUT_MS = 30_000

export function getQueryTimeoutMs(): number {
  const raw = process.env.QUERY_TIMEOUT_MS
  if (!raw) return DEFAULT_QUERY_TIMEOUT_MS
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_QUERY_TIMEOUT_MS
}

const DANGEROUS_SQL = /\b(DROP|DELETE|UPDATE|ALTER|TRUNCATE)\b/i

const READISH_PREFIX = /^\s*(WITH|SELECT|SHOW|EXPLAIN)\b/i

export type SqlAnalysis = {
  hasDangerousKeywords: boolean
  looksLikeReadQuery: boolean
  warnings: string[]
}

export function analyzeSql(sql: string): SqlAnalysis {
  const trimmed = sql.trim()
  const hasDangerousKeywords = DANGEROUS_SQL.test(trimmed)
  const looksLikeReadQuery = READISH_PREFIX.test(trimmed)
  const warnings: string[] = []
  if (!looksLikeReadQuery) {
    warnings.push(
      "This statement does not look like a read-only query (SELECT / WITH / SHOW / EXPLAIN). It may modify data or schema."
    )
  }
  return { hasDangerousKeywords, looksLikeReadQuery, warnings }
}

export function serializeCell(value: unknown): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === "bigint") return value.toString()
  if (value instanceof Buffer) {
    return { __pg: "bytea", base64: value.toString("base64") }
  }
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(serializeCell)
  return value
}

export function serializeRows(rows: Record<string, unknown>[]) {
  return rows.map((row) => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(row)) {
      out[k] = serializeCell(v)
    }
    return out
  })
}

const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/

export type QualifiedTable = { schema: string; table: string }

export function parseQualifiedTable(name: string): QualifiedTable {
  const trimmed = decodeURIComponent(name).trim()
  const parts = trimmed.split(".").filter(Boolean)
  if (parts.length === 1) {
    if (!IDENT.test(parts[0])) throw new Error("Invalid table name")
    return { schema: "public", table: parts[0] }
  }
  if (parts.length === 2) {
    if (!IDENT.test(parts[0]) || !IDENT.test(parts[1])) {
      throw new Error("Invalid table or schema name")
    }
    return { schema: parts[0], table: parts[1] }
  }
  throw new Error("Invalid table name")
}

function quoteIdent(id: string) {
  return `"${id.replace(/"/g, '""')}"`
}

export function qualifiedTableSql(q: QualifiedTable) {
  return `${quoteIdent(q.schema)}.${quoteIdent(q.table)}`
}

export async function listTables(databaseUrl: string): Promise<
  {
    schema: string
    name: string
    fullName: string
    rowEstimate: number | null
  }[]
> {
  return withPgClient(databaseUrl, async (client) => {
    await client.query(`SET statement_timeout = ${getQueryTimeoutMs()}`)
    const { rows } = await client.query<{
      schema: string
      name: string
      estimate: string | null
    }>(
      `SELECT n.nspname AS schema,
              c.relname AS name,
              c.reltuples::bigint AS estimate
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r'
         AND n.nspname NOT IN ('pg_catalog', 'information_schema')
       ORDER BY n.nspname, c.relname`
    )
    return rows.map((r) => ({
      schema: r.schema,
      name: r.name,
      fullName: `${r.schema}.${r.name}`,
      rowEstimate:
        r.estimate !== null && r.estimate !== undefined
          ? Number(r.estimate)
          : null,
    }))
  })
}

export type ColumnInfo = {
  name: string
  dataType: string
  isNullable: boolean
  default: string | null
}

async function getTableColumnsClient(
  client: Client,
  q: QualifiedTable
): Promise<ColumnInfo[]> {
  const { rows } = await client.query<{
    column_name: string
    data_type: string
    is_nullable: string
    column_default: string | null
  }>(
    `SELECT column_name, data_type, is_nullable, column_default
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2
     ORDER BY ordinal_position`,
    [q.schema, q.table]
  )
  return rows.map((c) => ({
    name: c.column_name,
    dataType: c.data_type,
    isNullable: c.is_nullable === "YES",
    default: c.column_default,
  }))
}

async function countTableRowsClient(
  client: Client,
  q: QualifiedTable
): Promise<number> {
  const sql = `SELECT COUNT(*)::bigint AS c FROM ${qualifiedTableSql(q)}`
  const { rows } = await client.query<{ c: string }>(sql)
  const v = rows[0]?.c
  return v ? Number(v) : 0
}

async function getTablePageClient(
  client: Client,
  q: QualifiedTable,
  limit: number,
  offset: number
): Promise<Record<string, unknown>[]> {
  // Default ordering by id for stable pagination
  try {
    const sql = `SELECT * FROM ${qualifiedTableSql(q)} ORDER BY id LIMIT $1 OFFSET $2`
    const { rows } = await client.query<Record<string, unknown>>(sql, [
      limit,
      offset,
    ])
    return serializeRows(rows)
  } catch {
    // Fallback if table has no id column
    const sql = `SELECT * FROM ${qualifiedTableSql(q)} LIMIT $1 OFFSET $2`
    const { rows } = await client.query<Record<string, unknown>>(sql, [
      limit,
      offset,
    ])
    return serializeRows(rows)
  }
}

export async function getTableViewerData(
  databaseUrl: string,
  q: QualifiedTable,
  limit: number,
  offset: number
): Promise<{
  columns: ColumnInfo[]
  totalRows: number
  rows: Record<string, unknown>[]
}> {
  return withPgClient(databaseUrl, async (client) => {
    await client.query(`SET statement_timeout = ${getQueryTimeoutMs()}`)
    const [columns, totalRows, rows] = await Promise.all([
      getTableColumnsClient(client, q),
      countTableRowsClient(client, q),
      getTablePageClient(client, q, limit, offset),
    ])
    return { columns, totalRows, rows }
  })
}

export type ExecuteSqlResult = {
  rows: Record<string, unknown>[]
  fields: { name: string }[]
  rowCount: number
  executionMs: number
  warnings: string[]
}

export async function executeSql(
  databaseUrl: string,
  sql: string,
  options: { allowUnsafe: boolean }
): Promise<ExecuteSqlResult> {
  const analysis = analyzeSql(sql)
  const warnings = [...analysis.warnings]
  if (analysis.hasDangerousKeywords && !options.allowUnsafe) {
    const err = new Error(
      "This query contains potentially destructive keywords (DROP, DELETE, UPDATE, ALTER, TRUNCATE). Enable “Allow unsafe” to run it."
    )
    ;(err as Error & { code?: string }).code = "SQL_GUARD"
    throw err
  }
  if (analysis.hasDangerousKeywords && options.allowUnsafe) {
    warnings.push(
      "Unsafe execution enabled: destructive keywords were detected."
    )
  }

  return withPgClient(databaseUrl, async (client) => {
    const timeoutMs = getQueryTimeoutMs()
    await client.query(`SET statement_timeout = ${timeoutMs}`)
    const started = performance.now()
    const result: QueryResult<Record<string, unknown>> = await client.query(sql)
    const executionMs = Math.round(performance.now() - started)
    const fields = result.fields?.map((f) => ({ name: f.name })) ?? []
    return {
      rows: serializeRows(result.rows ?? []),
      fields,
      rowCount: result.rowCount ?? result.rows?.length ?? 0,
      executionMs,
      warnings,
    }
  })
}
