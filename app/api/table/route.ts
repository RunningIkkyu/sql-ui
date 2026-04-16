import { NextResponse } from "next/server"

import { normalizeDatabaseUrl } from "@/lib/db"
import { getTableViewerData, parseQualifiedTable } from "@/lib/query"

export const runtime = "nodejs"

function clampLimit(n: number) {
  if (!Number.isFinite(n) || n < 1) return 50
  return Math.min(500, Math.floor(n))
}

function clampOffset(n: number) {
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.floor(n)
}

type Body = {
  databaseUrl?: string
  name?: string
  limit?: number
  offset?: number
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Body
    const databaseUrl =
      typeof body.databaseUrl === "string" ? body.databaseUrl : ""
    const name = typeof body.name === "string" ? body.name : ""
    normalizeDatabaseUrl(databaseUrl)
    const q = parseQualifiedTable(name)
    const limit = clampLimit(
      body.limit !== undefined ? Number(body.limit) : 50
    )
    const offset = clampOffset(
      body.offset !== undefined ? Number(body.offset) : 0
    )

    const { columns, totalRows, rows } = await getTableViewerData(
      databaseUrl,
      q,
      limit,
      offset
    )

    return NextResponse.json({
      schema: q.schema,
      table: q.table,
      fullName: `${q.schema}.${q.table}`,
      columns,
      totalRows,
      limit,
      offset,
      rows,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error"
    if (message.includes("Invalid")) {
      return NextResponse.json({ error: message }, { status: 400 })
    }
    if (message.includes("databaseUrl") || message.includes("postgres")) {
      return NextResponse.json({ error: message }, { status: 400 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
