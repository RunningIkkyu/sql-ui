import { NextResponse } from "next/server"

import { normalizeDatabaseUrl } from "@/lib/db"
import { executeSql } from "@/lib/query"

export const runtime = "nodejs"

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "NULL"
  if (typeof value === "number") return String(value)
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE"
  if (typeof value === "object")
    return `'${JSON.stringify(value).replace(/'/g, "''")}'`
  return `'${String(value).replace(/'/g, "''")}'`
}

function formatCondition(key: string, value: unknown): string {
  if (value === null || value === undefined) {
    return `${key} IS NULL`
  }
  return `${key} = ${formatValue(value)}`
}

type Body = {
  databaseUrl?: string
  table?: string
  column?: string
  value?: unknown
  primaryKey?: string
  primaryValue?: unknown
  rowData?: Record<string, unknown>
}

export async function POST(req: Request) {
  let sql = ""
  try {
    const body = (await req.json()) as Body
    console.log("[cell:update] request body", JSON.stringify(body))
    const databaseUrl =
      typeof body.databaseUrl === "string" ? body.databaseUrl : ""
    const table = typeof body.table === "string" ? body.table : ""
    const column = typeof body.column === "string" ? body.column : ""
    const value = body.value
    const primaryKey =
      typeof body.primaryKey === "string" ? body.primaryKey : ""
    const primaryValue = body.primaryValue
    const rowData = body.rowData as Record<string, unknown> | undefined

    normalizeDatabaseUrl(databaseUrl)

    if (!table || !column) {
      return NextResponse.json(
        { error: "Table and column are required" },
        { status: 400 }
      )
    }

    if (primaryKey && primaryValue !== undefined) {
      sql = `UPDATE ${table} SET ${column} = ${formatValue(value)} WHERE ${primaryKey} = ${formatValue(primaryValue)}`
    } else if (rowData) {
      // Prefer a stable identifier if present (common case: "id")
      if ("id" in rowData && rowData.id !== undefined && rowData.id !== null) {
        sql = `UPDATE ${table} SET ${column} = ${formatValue(value)} WHERE id = ${formatValue(rowData.id)}`
      } else {
        // Fallback: exclude updated column and avoid fragile fields (timestamps)
        const conditions = Object.entries(rowData)
          .filter(([k]) => k !== column && !k.endsWith("_at"))
          .map(([k, v]) => formatCondition(k, v))
          .join(" AND ")
        sql = `UPDATE ${table} SET ${column} = ${formatValue(value)} WHERE ${conditions}`
      }
    } else {
      return NextResponse.json(
        { error: "Either primaryKey/primaryValue or rowData is required" },
        { status: 400 }
      )
    }

    console.log("[cell:update] sql", sql)
    const result = await executeSql(databaseUrl, sql, { allowUnsafe: true })
    console.log("[cell:update] result", JSON.stringify(result))
    return NextResponse.json({ success: true, result })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error"
    console.error("[cell:update] error", message, sql)
    if (message.includes("databaseUrl") || message.includes("postgres")) {
      return NextResponse.json({ error: message, sql }, { status: 400 })
    }
    return NextResponse.json({ error: message, sql }, { status: 500 })
  }
}
