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
  primaryKey?: string
  primaryValue?: unknown
  rowData?: Record<string, unknown>
}

export async function POST(req: Request) {
  let sql = ""
  try {
    const body = (await req.json()) as Body
    const databaseUrl = body.databaseUrl || ""
    const table = body.table || ""
    const { primaryKey, primaryValue, rowData } = body

    normalizeDatabaseUrl(databaseUrl)

    if (!table) {
      return NextResponse.json({ error: "Table required" }, { status: 400 })
    }

    if (primaryKey && primaryValue !== undefined) {
      sql = `DELETE FROM ${table} WHERE ${primaryKey} = ${formatValue(primaryValue)}`
    } else if (rowData) {
      if ("id" in rowData && rowData.id != null) {
        sql = `DELETE FROM ${table} WHERE id = ${formatValue(rowData.id)}`
      } else {
        const conditions = Object.entries(rowData)
          .filter(([k]) => !k.endsWith("_at"))
          .map(([k, v]) => formatCondition(k, v))
          .join(" AND ")
        sql = `DELETE FROM ${table} WHERE ${conditions}`
      }
    } else {
      return NextResponse.json({ error: "No condition" }, { status: 400 })
    }

    const result = await executeSql(databaseUrl, sql, { allowUnsafe: true })
    return NextResponse.json({ success: true, result })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error"
    return NextResponse.json({ error: message, sql }, { status: 500 })
  }
}
